// Lesen und Prüfen der Tagesform, des Schlafs und der letzten Woche (Spec 009, Abschnitte 1, 6 und 7).
// Reine Funktionen, ohne Oberfläche, ohne Datenspeicher und ohne Aufrufe. Alles aus den Antworten
// von athletedata gilt als fremd: Jeder Wert wird geprüft, unbekannte Felder werden ignoriert,
// Ungültiges fällt einzeln weg. Nie wird ein Wert erfunden, nie steht 0 oder der Normalwert als Ersatz.
// Das «verdict» von athletedata wird nie gelesen: Die Empfehlung rechnet die App selbst (empfehlung.js).
import { istDatum, tageVerschieben, wocheBerechnen } from './datum.js';
import { artBestimmen, MINDESTDAUER_SEK } from './garmin.js';
import { planPruefen } from './plan.js';
import { istObjekt, istZahl } from './schritt.js';

export const TAGESFORM_SCHEMA = 1;
export const WOCHE_SCHEMA = 1;

// Gültige Bereiche. Was ausserhalb liegt, ist ein Messfehler und fällt weg.
const WERT = { von: 0, bis: 100 };
const HRV_MS = { von: 5, bis: 300 };
const PULS_BPM = { von: 25, bis: 150 };
const Z = { von: -10, bis: 10 };
const SCHLAF_MIN = { von: 1, bis: 1440 };
const STUNDEN = { von: 0, bis: 168 };
// Nur diese Arten zählen für «Letzte Woche». Skifahren, Spaziergänge und anderes nicht.
const WOCHE_ARTEN = new Set(['lauf', 'kraft', 'kurs', 'geraet']);

const imBereich = (x, { von, bis }) => istZahl(x) && x >= von && x <= bis;
const gerundet = (x, stellen = 0) => Math.round(x * 10 ** stellen) / 10 ** stellen;

/** Messung mit Normalwert und z, oder null ohne gültige Messung. Felder ohne gültigen Wert fehlen. */
function messung(name, wert, normal, z, bereich) {
  if (!imBereich(wert, bereich)) return null;
  const ergebnis = { [name]: gerundet(wert, 1) };
  if (imBereich(normal, bereich)) ergebnis.normal = gerundet(normal, 1);
  if (imBereich(z, Z)) ergebnis.z = gerundet(z, 2);
  return ergebnis;
}

/**
 * Tagesform aus «get_readiness_today». Ergebnis { datum, wert?, hrv?: { ms, normal?, z? },
 * ruhepuls?: { bpm, normal?, z? } } oder null (kein Objekt, kein gültiges «as_of»).
 * «hrv» gibt es nur mit gültiger Messung, «ruhepuls» auch: Ein z ohne Messung hat keine Bedeutung.
 */
export function bereitschaftLesen(payload) {
  if (!istObjekt(payload) || !istDatum(payload.as_of)) return null;
  const ergebnis = { datum: payload.as_of };
  if (imBereich(payload.readiness_score, WERT)) ergebnis.wert = gerundet(payload.readiness_score, 1);
  const kontext = istObjekt(payload.context) ? payload.context : {};
  const hrv = messung('ms', kontext.hrv, kontext.hrv_baseline_60d, kontext.hrv_z, HRV_MS);
  if (hrv) ergebnis.hrv = hrv;
  const ruhepuls = messung('bpm', kontext.resting_hr, kontext.rhr_baseline_60d, kontext.rhr_z, PULS_BPM);
  if (ruhepuls) ergebnis.ruhepuls = ruhepuls;
  return ergebnis;
}

/**
 * Schlaf der letzten Nacht aus «get_sleep»: die Nacht, deren «date» (Tag des Aufwachens) heute ist.
 * Ergebnis { min, wert?, laeuft } oder null ohne gültige Dauer. «laeuft»: Die Nacht ist noch nicht
 * fertig abgeglichen (still_syncing), dann bei der nächsten Gelegenheit wieder holen.
 */
export function schlafLesen(payload, heuteIso) {
  let naechte = null;
  if (Array.isArray(payload)) naechte = payload;
  else if (istObjekt(payload) && Array.isArray(payload.nights)) naechte = payload.nights;
  if (naechte === null || !istDatum(heuteIso)) return null;
  const nacht = naechte.filter(istObjekt).find((n) => n.date === heuteIso && imBereich(n.asleep_min, SCHLAF_MIN));
  if (!nacht) return null;
  const ergebnis = { min: Math.round(nacht.asleep_min) };
  if (imBereich(nacht.score, WERT)) ergebnis.wert = Math.round(nacht.score);
  ergebnis.laeuft = nacht.still_syncing === true;
  return ergebnis;
}

/** Montag der Woche vor der Woche von «heuteIso». */
export function letzterMontag(heuteIso) {
  return tageVerschieben(wocheBerechnen(heuteIso)[0].iso, -7);
}

/**
 * Stunden aller Läufe, Kraft-, Kurs- und Gerätetrainings ab 5 Minuten, Montag bis Sonntag ab
 * «montagIso». «aktivitaeten» kommen aus aktivitaetenLesen (garmin.js). Auf 0,01 h gerundet.
 * Die Art kommt aus der Liste (activityType), wie in Spec 008 ohne Einzelansicht.
 */
export function wocheStunden(aktivitaeten, montagIso) {
  const sonntag = tageVerschieben(montagIso, 6);
  const sekunden = (Array.isArray(aktivitaeten) ? aktivitaeten : [])
    .filter((a) => istObjekt(a) && typeof a.datum === 'string' && a.datum >= montagIso && a.datum <= sonntag)
    .filter((a) => istZahl(a.dauerSek) && a.dauerSek >= MINDESTDAUER_SEK && WOCHE_ARTEN.has(artBestimmen(a.typ)))
    .reduce((summe, a) => summe + a.dauerSek, 0);
  return gerundet(sekunden / 3600, 2);
}

/**
 * Geplante Stunden der Woche ab «montagIso» aus dem Plan-Dokument: Summe von «dauerMin» aller
 * Einheiten ausser «ruhe». null ohne lesbaren Plan, und auch, wenn einer Einheit eine gültige Dauer
 * fehlt: Sonst stünde ein zu tiefer Plan da, ohne dass man es merkt.
 */
export function geplantStunden(planDokument, montagIso) {
  const geprueft = planPruefen(planDokument, montagIso);
  if (geprueft.zustand !== 'ok') return null;
  let minuten = 0;
  for (const einheit of geprueft.einheiten) {
    if (einheit.art === 'ruhe') continue;
    if (!istZahl(einheit.dauerMin) || einheit.dauerMin <= 0) return null;
    minuten += einheit.dauerMin;
  }
  return gerundet(minuten / 60, 2);
}

const istZeitpunkt = (x) => typeof x === 'string' && !Number.isNaN(Date.parse(x)) && /^\d{4}-\d{2}-\d{2}T/.test(x);

/** Gespeicherte Messung prüfen (Feldname «ms» oder «bpm»). */
function gespeicherteMessung(daten, name, bereich) {
  return istObjekt(daten) ? messung(name, daten[name], daten.normal, daten.z, bereich) : null;
}

/**
 * Gespeichertes Dokument «tagesform/<datum>» prüfen (Abschnitt 7).
 * - { zustand: 'ok', tagesform: { datum, stand?, wert?, hrv?, ruhepuls?, schlaf? } }
 * - { zustand: 'zu-neu' }: höheres schema, nie überschreiben.
 * - { zustand: 'unlesbar' }: kein Objekt oder das Datum passt nicht zum Schlüssel.
 */
export function tagesformDokumentPruefen(daten, datum) {
  if (!istObjekt(daten)) return { zustand: 'unlesbar' };
  if (daten.schema !== undefined && daten.schema !== TAGESFORM_SCHEMA) return { zustand: 'zu-neu' };
  if (!istDatum(datum) || daten.datum !== datum) return { zustand: 'unlesbar' };
  const tagesform = { datum };
  if (istZeitpunkt(daten.stand)) tagesform.stand = daten.stand;
  if (imBereich(daten.wert, WERT)) tagesform.wert = gerundet(daten.wert, 1);
  const hrv = gespeicherteMessung(daten.hrv, 'ms', HRV_MS);
  if (hrv) tagesform.hrv = hrv;
  const ruhepuls = gespeicherteMessung(daten.ruhepuls, 'bpm', PULS_BPM);
  if (ruhepuls) tagesform.ruhepuls = ruhepuls;
  if (istObjekt(daten.schlaf) && imBereich(daten.schlaf.min, SCHLAF_MIN)) {
    tagesform.schlaf = { min: Math.round(daten.schlaf.min) };
    if (imBereich(daten.schlaf.wert, WERT)) tagesform.schlaf.wert = Math.round(daten.schlaf.wert);
  }
  return { zustand: 'ok', tagesform };
}

/**
 * Gespeichertes Dokument «woche/<montag>» prüfen.
 * - { zustand: 'ok', woche: { montag, stand?, stunden, geplantStunden? } }, sonst 'zu-neu' oder 'unlesbar'.
 */
export function wocheDokumentPruefen(daten, montag) {
  if (!istObjekt(daten)) return { zustand: 'unlesbar' };
  if (daten.schema !== undefined && daten.schema !== WOCHE_SCHEMA) return { zustand: 'zu-neu' };
  if (!istDatum(montag) || daten.montag !== montag || !imBereich(daten.stunden, STUNDEN)) return { zustand: 'unlesbar' };
  const woche = { montag, stunden: gerundet(daten.stunden, 2) };
  if (istZeitpunkt(daten.stand)) woche.stand = daten.stand;
  if (imBereich(daten.geplantStunden, STUNDEN)) woche.geplantStunden = gerundet(daten.geplantStunden, 2);
  return { zustand: 'ok', woche };
}

const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Der Messwert, an dem man erkennt, ob es dieselbe Messung ist. */
const MESSFELD = Object.freeze({ hrv: 'ms', ruhepuls: 'bpm', schlaf: 'min' });

/**
 * Neue Werte über die alten legen (Abschnitt 7): Was neu gültig da ist, ersetzt den alten Wert, was
 * neu fehlt, lässt den alten stehen. Nie wird ein vorhandener Wert durch «fehlt» ersetzt.
 * Innerhalb von hrv, ruhepuls und schlaf gilt dasselbe pro Feld, aber nur, solange die Messung gleich
 * ist (gleiche ms, bpm oder min). Bei einer neuen Messung gilt das neue Objekt ganz: Ein altes z oder
 * ein alter Schlafwert gehört nie zu einer neuen Messung.
 * - alt: geprüfte Tagesform (oder null), neu: { wert?, hrv?, ruhepuls?, schlaf? }
 * Ergebnis { dokument (ohne schema und stand), geaendert }.
 */
export function tagesformZusammenfuehren(alt, neu, datum) {
  const basis = istObjekt(alt) ? alt : {};
  const dokument = { datum };
  for (const feld of ['wert', 'hrv', 'ruhepuls', 'schlaf']) {
    const vorher = basis[feld];
    const jetzt = istObjekt(neu) ? neu[feld] : undefined;
    if (jetzt === undefined || jetzt === null) {
      if (vorher !== undefined) dokument[feld] = vorher;
      continue;
    }
    // Teilwerte (zum Beispiel z) fallen nie weg, wenn dieselbe Messung sie schon hatte
    const messung = MESSFELD[feld];
    const dieselbe = istObjekt(jetzt) && istObjekt(vorher) && messung !== undefined && jetzt[messung] === vorher[messung];
    dokument[feld] = dieselbe ? { ...vorher, ...jetzt } : jetzt;
  }
  const ohneStand = ({ stand, ...rest }) => rest;
  return { dokument, geaendert: !gleich(ohneStand({ ...basis, datum }), dokument) };
}
