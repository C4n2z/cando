// Regeln für die Rückmeldung nach dem Training (Spec 006, Abschnitte 1 und 4).
// Reine Funktionen, ohne Oberfläche und ohne Datenspeicher. Die Uhr wird übergeben.
//
// Prüfen: Ein gespeichertes Dokument wird nie verändert. Ungültige Felder fallen
// einzeln weg, eine Übung ohne gültiges Gewicht oder Ergebnis ganz.
// Erstellen: Aus den Eingaben im Formular wird das Dokument zum Speichern.
// Eine Übung zählt nur mit gültigem Gewicht und Ergebnis. Nichts wird gerundet
// oder erfunden.
import { istDatum } from './datum.js';
import { ARTEN } from './plan.js';
import { istObjekt, istZahl, textVon } from './schritt.js';
import { kennungPruefen, kgGueltig } from './uebung.js';

export const RUECKMELDUNG_SCHEMA = 1;
/** Ergebnisse des schwächsten Satzes: mit Spanne (zum Beispiel 6 bis 8) und ohne. */
export const ERGEBNISSE_SPANNE = ['oben', 'mitte', 'unten'];
export const ERGEBNISSE_OHNE = ['geschafft', 'nicht'];
export const NOTIZ_HOECHSTENS = 2000;
export const KG_FEHLER = 'Gib 0,5 bis 500 kg ein.';

/** Schlüssel im Datenspeicher, zum Beispiel «rueckmeldung/2026-12-29_kraft-oben», oder null. */
export function rueckmeldungSchluessel(datum, id) {
  const kennung = kennungPruefen(id);
  return istDatum(datum) && kennung !== null ? `rueckmeldung/${datum}_${kennung}` : null;
}

/**
 * Gewicht aus dem Eingabefeld: Zahl oder null. Komma und Punkt sind erlaubt,
 * Leerzeichen am Rand und «kg» dahinter auch. Höchstens eine Nachkommastelle:
 * «50,25» ist ungültig und wird nicht still gerundet.
 */
export function kgLesen(eingabe) {
  if (istZahl(eingabe)) return kgGueltig(eingabe) ? Math.round(eingabe * 10) / 10 : null;
  if (typeof eingabe !== 'string') return null;
  const text = eingabe.trim().replace(/\s*kg$/i, '');
  if (!/^\d{1,3}([.,]\d)?$/.test(text)) return null;
  const kg = Number(text.replace(',', '.'));
  return kgGueltig(kg) ? kg : null;
}

/** «oben», «mitte» und «unten» passen nur mit Spanne, «geschafft» und «nicht» nur ohne. */
export function ergebnisPasst(ergebnis, mitSpanne) {
  return (mitSpanne ? ERGEBNISSE_SPANNE : ERGEBNISSE_OHNE).includes(ergebnis);
}

const istGanzAb1 = (x) => Number.isInteger(x) && x >= 1;
const istZeitpunkt = (x) => typeof x === 'string'
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(x) && !Number.isNaN(Date.parse(x));

/**
 * Wiederholungen einer gespeicherten Übung. von allein heisst: ein Ziel, keine
 * Spanne. bis gilt nur mit gültigem von und von < bis. Sonst fallen beide weg,
 * damit nie unklar ist, ob es eine Spanne gab.
 */
function spannePruefen(von, bis) {
  if (bis === undefined || bis === null) return { von: istGanzAb1(von) ? von : null, bis: null };
  if (istGanzAb1(von) && istGanzAb1(bis) && von < bis) return { von, bis };
  return { von: null, bis: null };
}

/** Eine gespeicherte Übung oder null, wenn Kennung, Gewicht oder Ergebnis fehlt. */
function gespeicherteUebungPruefen(daten) {
  if (!istObjekt(daten)) return null;
  const uebung = kennungPruefen(daten.uebung);
  if (uebung === null || !kgGueltig(daten.kg)) return null;
  const { von, bis } = spannePruefen(daten.von, daten.bis);
  if (!ergebnisPasst(daten.ergebnis, bis !== null)) return null;
  return {
    uebung,
    name: textVon(daten.name),
    kg: Math.round(daten.kg * 10) / 10,
    anzahl: istGanzAb1(daten.anzahl) ? daten.anzahl : null,
    von,
    bis,
    ergebnis: daten.ergebnis,
  };
}

/**
 * Prüft eine gespeicherte Rückmeldung.
 * - { zustand: 'zu-neu' }: schema ist weder fehlend noch 1, zum Beispiel 2 oder "2".
 *   Diese App kennt es nicht. Nie überschreiben.
 * - { zustand: 'unlesbar' }: kein Objekt, kein gültiges Datum oder keine gültige einheitId.
 * - { zustand: 'ok', rueckmeldung }
 * schmerzen: true oder false, alles andere null (unbekannt). Die Notiz bleibt ganz,
 * auch über 2000 Zeichen (Entscheid von Can: nichts wird abgeschnitten).
 */
export function rueckmeldungPruefen(daten) {
  if (!istObjekt(daten)) return { zustand: 'unlesbar' };
  if (daten.schema !== undefined && daten.schema !== RUECKMELDUNG_SCHEMA) return { zustand: 'zu-neu' };
  const einheitId = kennungPruefen(daten.einheitId);
  if (!istDatum(daten.datum) || einheitId === null) return { zustand: 'unlesbar' };
  const anstrengung = Number.isInteger(daten.anstrengung) && daten.anstrengung >= 1 && daten.anstrengung <= 10
    ? daten.anstrengung : null;
  return {
    zustand: 'ok',
    rueckmeldung: {
      datum: daten.datum,
      einheitId,
      titel: textVon(daten.titel),
      art: ARTEN.includes(daten.art) ? daten.art : null,
      ausweich: daten.ausweich === true,
      anstrengung,
      schmerzen: typeof daten.schmerzen === 'boolean' ? daten.schmerzen : null,
      notiz: typeof daten.notiz === 'string' ? daten.notiz : '',
      uebungen: Array.isArray(daten.uebungen) ? daten.uebungen.map(gespeicherteUebungPruefen).filter(Boolean) : [],
      gespeichert: istZeitpunkt(daten.gespeichert) ? daten.gespeichert : null,
    },
  };
}

/** Eine Übung zum Speichern. anzahl, von und bis nur, wenn bekannt. */
function uebungZumSpeichern(uebung, kg, ergebnis) {
  const eintrag = { uebung: uebung.uebung, name: uebung.name, kg };
  if (uebung.anzahl !== null) eintrag.anzahl = uebung.anzahl;
  if (uebung.von !== null) eintrag.von = uebung.von;
  if (uebung.bis !== null) eintrag.bis = uebung.bis;
  eintrag.ergebnis = ergebnis;
  return eintrag;
}

/**
 * Macht aus den Eingaben das Dokument zum Speichern oder sagt, was fehlt.
 * - einheit: geprüfte Einheit aus planPruefen, mit «uebungen».
 * - ausweich: true, wenn das Ausweichtraining gemacht wurde. Dann kommen Titel
 *   und Übungen vom Ausweichtraining, Datum, id und art vom Kurs.
 * - eingaben: { anstrengung, schmerzen, notiz, gewichte: { <uebung>: { kgText, ergebnis } } }
 * - jetzt: Date, wird als «gespeichert» eingetragen.
 * Ergebnis: { ok: true, schluessel, dokument } oder { ok: false, fehler }.
 * fehler in der Reihenfolge des Formulars: { feld: 'anstrengung' }, { feld: 'kg', uebung },
 * { feld: 'notiz' }. Ohne gültige Einheit nur { feld: 'einheit' }.
 */
export function rueckmeldungErstellen({ einheit, ausweich = false, eingaben, jetzt }) {
  const quelle = ausweich === true ? einheit?.ausweich : einheit;
  const schluessel = istObjekt(einheit) ? rueckmeldungSchluessel(einheit.datum, einheit.id) : null;
  if (schluessel === null || !istObjekt(quelle)) return { ok: false, fehler: [{ feld: 'einheit' }] };

  const werte = istObjekt(eingaben) ? eingaben : {};
  const gewichte = istObjekt(werte.gewichte) ? werte.gewichte : {};
  const fehler = [];
  const { anstrengung } = werte;
  const anstrengungGueltig = Number.isInteger(anstrengung) && anstrengung >= 1 && anstrengung <= 10;
  if (!anstrengungGueltig) fehler.push({ feld: 'anstrengung' });

  const uebungen = [];
  for (const uebung of Array.isArray(quelle.uebungen) ? quelle.uebungen : []) {
    const eingabe = Object.hasOwn(gewichte, uebung.uebung) && istObjekt(gewichte[uebung.uebung])
      ? gewichte[uebung.uebung] : {};
    // Ohne passendes Ergebnis gilt die Übung als nicht gemacht, auch mit Gewicht im Feld
    if (!ergebnisPasst(eingabe.ergebnis, uebung.bis !== null)) continue;
    const kg = kgLesen(eingabe.kgText);
    if (kg === null) fehler.push({ feld: 'kg', uebung: uebung.uebung });
    else uebungen.push(uebungZumSpeichern(uebung, kg, eingabe.ergebnis));
  }

  const notiz = typeof werte.notiz === 'string' ? werte.notiz : '';
  if ([...notiz].length > NOTIZ_HOECHSTENS) fehler.push({ feld: 'notiz' });
  if (fehler.length > 0) return { ok: false, fehler };

  return {
    ok: true,
    schluessel,
    dokument: {
      schema: RUECKMELDUNG_SCHEMA,
      datum: einheit.datum,
      einheitId: einheit.id,
      titel: textVon(quelle.titel),
      art: einheit.art ?? null,
      ausweich: ausweich === true,
      anstrengung,
      schmerzen: werte.schmerzen === true,
      notiz,
      uebungen,
      gespeichert: jetzt.toISOString(),
    },
  };
}
