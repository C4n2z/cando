// Gewichtsvorschlag und Hinweis nach Schmerzen für die Anzeige im Training (Spec 006, Abschnitte 2
// und 3). Reine Funktionen, ohne Oberfläche. Gerechnet wird in vorschlag.js; hier wird nur bestimmt,
// was in den Zeilen und über dem Training steht. Der Plan wird nie verändert, auch die übergebenen
// Zeilen nicht: Es entstehen neue.
import { istDatum, wochentagName } from './datum.js';
import { NBSP, zahlKurz } from './format.js';
import { istObjekt, startgewichtReserveBestimmen } from './schritt.js';
import { schmerzenStand, uebungVorschlagen } from './vorschlag.js';

/** Steht ruhig unter dem vorgeschlagenen Gewicht. */
export const VORSCHLAG_WORT = 'Vorschlag';
/** Ruhiger Satz, wenn sich die Rückmeldungen nicht laden lassen (Spec 006, Abschnitt 4). */
export const GEWICHTE_LADEFEHLER = 'Deine letzten Gewichte lassen sich gerade nicht laden.';
/** Höchstens so alt darf die Meldung «Schmerzen oder krank» für den Hinweis sein. */
const HINWEIS_TAGE = 7;
const TAG_MS = 24 * 60 * 60 * 1000;

const tageZwischen = (von, bis) => Math.round((Date.parse(`${bis}T00:00:00Z`) - Date.parse(`${von}T00:00:00Z`)) / TAG_MS);

/** Vorlesetext eines Gewichts, gleich gebaut wie in zeile.js, zum Beispiel «24 kg pro Hand». */
function gewichtVorlesen(zahl, anzahl) {
  if (anzahl === 2) return `${zahl} kg pro Hand`;
  if (anzahl !== null && anzahl >= 3) return `${anzahl} Stück, je ${zahl} kg`;
  return `${zahl} kg`;
}

/**
 * Vorschlag oder Hinweis für eine Übung: { art: 'vorschlag', kg, grund }, { art: 'plan', hinweis }
 * oder null. «gewicht» ist das Gewicht der Anzeige (zeile.js), seine Zahl «kg» gilt als Plan.
 */
function vorschlagFuer(uebung, gewicht, { einheitDatum, liste }) {
  if (!istObjekt(uebung) || !istObjekt(gewicht)) return null;
  return uebungVorschlagen({ uebung, planKg: gewicht.kg ?? null, einheitDatum, liste });
}

/**
 * Eine Zeile mit Vorschlag: statt «?» das Gewicht, darunter «Vorschlag», und der Grund. Nennt der
 * Plan ein Gewicht und wich das letzte gemeldete ab, nur der Grund «Letztes Mal 6 kg.».
 */
function zeileMitVorschlag(zeile, kontext) {
  if (!istObjekt(zeile)) return zeile;
  const vorschlag = vorschlagFuer(zeile.uebung, zeile.gewicht, kontext);
  if (vorschlag?.art === 'plan') return vorschlag.hinweis ? { ...zeile, grund: vorschlag.hinweis } : zeile;
  if (vorschlag?.art !== 'vorschlag') return zeile;
  const zahl = zahlKurz(vorschlag.kg);
  return {
    ...zeile,
    gewicht: {
      ...zeile.gewicht,
      gross: zahl,
      klein: 'kg',
      kg: vorschlag.kg,
      unbekannt: false,
      vorschlag: true,
      vorlesen: `${gewichtVorlesen(zahl, zeile.uebung.anzahl)}, ${VORSCHLAG_WORT}`,
    },
    gewichtUnbekannt: false,
    startgewichtReserve: null,
    grund: vorschlag.grund,
  };
}

/**
 * Ein Rahmen: jeder Teil wie eine Zeile. Hat der Rahmen selbst eine Übung mit Vorschlag, steht im
 * Unterkopf das Gewicht und danach «Vorschlag»; der Grund kommt als eigene Zeile darunter.
 * Ob noch ein «?» übrig ist (Satz zum Startgewicht), wird aus den neuen Teilen bestimmt.
 */
function rahmenMitVorschlag(rahmen, kontext) {
  const teile = Array.isArray(rahmen.teile) ? rahmen.teile.map((teil) => zeileMitVorschlag(teil, kontext)) : [];
  let { unterKopf, eigenesUnbekannt, gewicht } = rahmen;
  let grund = rahmen.grund ?? null;
  const vorschlag = vorschlagFuer(rahmen.uebung, rahmen.gewicht, kontext);
  const stelle = rahmen.gewichtStelle;
  if (vorschlag?.art === 'vorschlag' && Number.isInteger(stelle) && stelle >= 0 && Array.isArray(unterKopf)) {
    const text = gewichtVorlesen(zahlKurz(vorschlag.kg), rahmen.uebung.anzahl).replaceAll(' ', NBSP);
    unterKopf = [...unterKopf.slice(0, stelle), text, VORSCHLAG_WORT, ...unterKopf.slice(stelle + 1)];
    eigenesUnbekannt = false;
    gewicht = { ...gewicht, kg: vorschlag.kg, unbekannt: false, vorschlag: true };
    grund = vorschlag.grund;
  } else if (vorschlag?.art === 'plan' && vorschlag.hinweis) {
    grund = vorschlag.hinweis;
  }
  return {
    ...rahmen,
    unterKopf,
    teile,
    gewicht,
    grund,
    eigenesUnbekannt,
    gewichtUnbekannt: eigenesUnbekannt === true || teile.some((teil) => teil?.gewichtUnbekannt === true),
    startgewichtReserve: startgewichtReserveBestimmen(eigenesUnbekannt === true, rahmen.reserveOben ?? null, teile),
  };
}

/**
 * Die Anzeigen einer Einheit (zeile.js) mit Gewichtsvorschlag und Grund. Neue Liste, die alte
 * bleibt unverändert. «liste»: geordnete Rückmeldungen (rueckmeldungenOrdnen), «einheitDatum»: Tag
 * der Einheit. Ohne frühere Rückmeldung bleibt die Zeile, wie sie ist («?»).
 */
export function anzeigenMitVorschlag(anzeigen, { einheitDatum, liste }) {
  if (!Array.isArray(anzeigen)) return [];
  if (!istDatum(einheitDatum) || !Array.isArray(liste) || liste.length === 0) return [...anzeigen];
  const kontext = { einheitDatum, liste };
  return anzeigen.map((anzeige) => {
    if (!istObjekt(anzeige)) return anzeige;
    return anzeige.art === 'rahmen' ? rahmenMitVorschlag(anzeige, kontext) : zeileMitVorschlag(anzeige, kontext);
  });
}

/**
 * true, wenn in den Anzeigen eine Übung mit Kennung noch «?» zeigt: Dort hätte ein Vorschlag
 * stehen können. Dann gehört der Satz GEWICHTE_LADEFEHLER dazu.
 */
export function uebungOhneGewicht(anzeigen) {
  if (!Array.isArray(anzeigen)) return false;
  const offen = (zeile) => istObjekt(zeile) && istObjekt(zeile.uebung) && zeile.gewicht?.unbekannt === true;
  return anzeigen.some((anzeige) => offen(anzeige)
    || (anzeige?.art === 'rahmen' && Array.isArray(anzeige.teile) && anzeige.teile.some(offen)));
}

/**
 * Hinweis über dem Training (Spec 006, Abschnitt 3), oder null. Nur, wenn die neueste klare
 * Meldung «Schmerzen oder krank» sagt und höchstens 7 Tage alt ist, gezählt ab «heuteIso».
 * «unklar» und «nein» geben null: Die App stellt keine Diagnose.
 */
export function schmerzHinweisBestimmen(liste, heuteIso) {
  if (!istDatum(heuteIso)) return null;
  const stand = schmerzenStand(liste, heuteIso);
  if (stand.zustand !== 'ja' || !istDatum(stand.datum)) return null;
  const tage = tageZwischen(stand.datum, heuteIso);
  if (tage < 0 || tage > HINWEIS_TAGE) return null;
  let wann = `am ${wochentagName(stand.datum)}`;
  if (tage === 0) wann = 'heute';
  else if (tage === 1) wann = 'gestern';
  else if (tage === HINWEIS_TAGE) wann = `am letzten ${wochentagName(stand.datum)}`;
  return `Du hast ${wann} Schmerzen oder krank gemeldet. Mach nichts Hartes, bis es vorbei ist. `
    + 'Wird es nicht besser, lass es abklären.';
}
