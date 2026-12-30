// Umrechnen der Antworten von athletedata (Spec 008, Abschnitte 2 bis 4). Reine Funktionen, ohne
// Oberfläche, ohne Datenspeicher und ohne Aufrufe. Alles aus den Antworten gilt als fremd: Jeder
// Wert wird geprüft, unbekannte Felder werden ignoriert, Ungültiges fällt weg. Nie wird ein Wert
// erfunden: 0 heisst «fehlt».
//
// Zonen kommen nur aus den Zonen der Uhr («watchHrZones»). Die eigene Rechnung von athletedata wird
// nie gelesen.
import { AUSWERTUNG_SCHEMA, zonenPruefen } from './auswertung.js';
import { istDatum } from './datum.js';
import {
  dauerSekunden, ganz, istObjekt, istZahl, textVon,
} from './schritt.js';

/** Kürzeste Dauer, die als Training zählt (sonst versehentlich gestartet). */
export const MINDESTDAUER_SEK = 300;
/** Höchstens so viele Werte pro Kurve und Punkte pro Strecke (Spec 007). */
export const HOECHSTENS_WERTE = 1500;
/** Abstand der Werte im Verlauf, wenn das Training kurz genug ist. */
export const ABTASTEN_SEK = 10;

const DAUER_HOECHSTENS = 86400;
const DISTANZ_HOECHSTENS = 300000;
const PULS = { von: 30, bis: 230 };
const PACE = { von: 120, bis: 1200 };
const KMH_MINDESTENS = 3;
const RUNDE = { von: 980, bis: 1020 };
const ORT = { von: 2, bis: 40 };

const imBereich = (x, { von, bis }) => istZahl(x) && x >= von && x <= bis;

/**
 * Antwort eines Werkzeugs: `payload` als Objekt (oder Liste) oder als JSON-Text. Sonst null.
 * Wirft nie, auch nicht bei kaputtem JSON.
 */
export function payloadLesen(ergebnis) {
  const roh = istObjekt(ergebnis) ? ergebnis.payload : undefined;
  if (typeof roh === 'string') {
    try {
      const gelesen = JSON.parse(roh);
      return gelesen !== null && typeof gelesen === 'object' ? gelesen : null;
    } catch {
      return null;
    }
  }
  return roh !== null && typeof roh === 'object' ? roh : null;
}

/**
 * true, wenn `payload` ein Text ist, der kein JSON ist: So antwortet die Liste, wenn es im Zeitraum
 * kein Training gibt. Der Wortlaut zählt nie. Leerer Text und Text, der mit «{» oder «[» beginnt
 * (abgeschnittenes JSON), sind kein Satz. Auch nie ein Satz: ein Ergebnis mit `isError: true` und
 * ein Text mit einer Adresse (zum Beispiel der Link zum Verbinden). Das bleibt ein Fehler. Wirft nie.
 */
export function payloadIstSatz(ergebnis) {
  if (!istObjekt(ergebnis) || ergebnis.isError === true) return false;
  const roh = ergebnis.payload;
  if (typeof roh !== 'string') return false;
  const text = roh.trim();
  if (text === '' || text.startsWith('{') || text.startsWith('[') || /https?:\/\//i.test(text)) return false;
  try {
    JSON.parse(text);
    return false;
  } catch {
    return true;
  }
}

/** Kennung bei Garmin als Text aus 1 bis 20 Ziffern, sonst null. Zahlen werden zu Text. */
export function garminIdPruefen(x) {
  const text = Number.isSafeInteger(x) && x > 0 ? String(x) : x;
  return typeof text === 'string' && /^\d{1,20}$/.test(text) ? text : null;
}

/** Zahl grösser als 0, sonst null (0 heisst bei Garmin: fehlt). */
const positiv = (x) => (istZahl(x) && x > 0 ? x : null);

/**
 * Liste der Trainings aus «garmin_get_activities»: aus `activities` oder direkt eine Liste.
 * Ergebnis: [{ id, datum, dauerSek, start, typ, name, distanzM, pulsSchnitt, pulsMax, paceMin }]
 * oder null, wenn die Antwort keine Liste hat. Einträge ohne gültige Kennung, Tag oder Dauer fallen weg.
 */
export function aktivitaetenLesen(payload) {
  let liste = null;
  if (Array.isArray(payload)) liste = payload;
  else if (istObjekt(payload) && Array.isArray(payload.activities)) liste = payload.activities;
  if (liste === null) return null;
  return liste.filter(istObjekt).map((roh) => ({
    id: garminIdPruefen(roh.activityId),
    datum: istDatum(roh.local_date) ? roh.local_date : null,
    dauerSek: imBereich(roh.durationInSeconds, { von: 1, bis: DAUER_HOECHSTENS }) ? Math.round(roh.durationInSeconds) : null,
    start: istZahl(roh.startTimeInSeconds) ? roh.startTimeInSeconds : 0,
    typ: textVon(roh.activityType),
    name: textVon(roh.activityName),
    distanzM: positiv(roh.distanceInMeters),
    pulsSchnitt: positiv(roh.averageHeartRateInBeatsPerMinute),
    pulsMax: positiv(roh.maxHeartRateInBeatsPerMinute),
    paceMin: positiv(roh.averagePaceInMinutesPerKilometer),
  })).filter((a) => a.id !== null && a.datum !== null && a.dauerSek !== null);
}

// Art nach Spec 008, Abschnitt 3. «geraet» vor «kurs», sonst gälte «indoor cardio» als Kurs.
const ARTEN_MUSTER = [
  ['lauf', ['run']],
  ['kraft', ['strength', 'weight']],
  ['geraet', ['rowing', 'skierg', 'indoorcardio', 'elliptical', 'stair']],
  ['kurs', ['hiit', 'hyrox', 'crossfit', 'cardio', 'functional']],
];

/**
 * Art eines Trainings aus dem Text von Garmin: «lauf», «kraft», «geraet», «kurs» oder «anderes».
 * Ohne Gross- und Kleinschreibung und ohne Trennzeichen: «TREADMILL_RUNNING» → «lauf».
 */
export function artBestimmen(text) {
  const rein = textVon(text).toLowerCase().replace(/[\s_\-./]+/g, '');
  if (rein === '') return 'anderes';
  return ARTEN_MUSTER.find(([, muster]) => muster.some((m) => rein.includes(m)))?.[0] ?? 'anderes';
}

/** Die Einzelansicht oder null, wenn sie nicht «ok» ist oder keine `activity` hat. */
function detailAktivitaet(detail) {
  if (!istObjekt(detail) || (detail.status !== undefined && detail.status !== 'ok')) return null;
  return istObjekt(detail.activity) ? detail.activity : null;
}

/**
 * true, wenn sich mit der Einzelansicht speichern lässt: ein Objekt mit status «ok» und `activity`.
 * Sonst (Text, null, ohne status oder nicht «ok») wird nicht gespeichert, damit die Zonen nicht für
 * immer fehlen.
 */
export function detailBrauchbar(detail) {
  return istObjekt(detail) && detail.status === 'ok' && istObjekt(detail.activity);
}

/** Art aus der Einzelansicht (`activity.sportType`), sonst aus der Liste (`activityType`). */
export function artAusDetail(detail, aktivitaet) {
  const sport = textVon(detailAktivitaet(detail)?.sportType);
  return artBestimmen(sport !== '' ? sport : aktivitaet?.typ);
}

/**
 * true für Spaziergänge und Wanderungen: `activityType` der Liste enthält ohne Gross- und
 * Kleinschreibung und Trennzeichen «walk» oder «hik» (Entscheid von Can). Sie zählen nicht zu den
 * 4 Trainings und werden nie einzeln abgefragt.
 */
export function spaziergang(aktivitaet) {
  const rein = textVon(aktivitaet?.typ).toLowerCase().replace(/[\s_\-./]+/g, '');
  return rein.includes('walk') || rein.includes('hik');
}

/** Zeit wie «1h02m13s», «33m34s», «45s» oder «0s» in Sekunden, sonst null. */
export function zeitInSekunden(text) {
  const treffer = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(textVon(text));
  if (!treffer || textVon(text) === '') return null;
  const [, h = '0', m = '0', s = '0'] = treffer;
  const sek = Number(h) * 3600 + Number(m) * 60 + Number(s);
  return sek <= DAUER_HOECHSTENS ? sek : null;
}

/** Bereich «96-132 bpm» → { von: 96, oben: 132 }, «185+ bpm» → { von: 185, oben: null }, sonst null. */
function bereichLesen(text) {
  const treffer = /^(\d{2,3})\s*(?:[-–]\s*(\d{2,3})|\+)?\s*(?:bpm)?$/i.exec(textVon(text));
  if (!treffer) return null;
  return { von: Number(treffer[1]), oben: treffer[2] === undefined ? null : Number(treffer[2]) };
}

/**
 * Zonen nur aus den Zonen der Uhr: `activity.watchHrZones.zones.z1` bis `z5`.
 * «96-132 bpm» und «132-167 bpm» werden zu 96–131 und 132–166, Zone 5 hat kein `bis`.
 * Gelesen werden nur z1 bis z5, alles andere (auch «belowZ1») nie. Am Ende prüft zonenPruefen aus
 * Spec 007. Ergebnis: [{ zone, von, bis?, sek }] oder null.
 */
export function zonenAusUhr(detail) {
  const zonen = detailAktivitaet(detail)?.watchHrZones?.zones;
  if (!istObjekt(zonen)) return null;
  const liste = [];
  for (let nummer = 1; nummer <= 5; nummer += 1) {
    const zone = zonen[`z${nummer}`];
    if (!istObjekt(zone)) return null;
    const bereich = bereichLesen(zone.range);
    const sek = zeitInSekunden(zone.time);
    if (bereich === null || sek === null) return null;
    const eintrag = { zone: nummer, von: bereich.von, sek };
    if (nummer < 5) {
      if (bereich.oben === null) return null;
      eintrag.bis = bereich.oben - 1;
    }
    liste.push(eintrag);
  }
  return zonenPruefen(liste) === null ? null : liste;
}

/**
 * Schnellster und langsamster km aus den Runden (`lap_dynamics.laps`), die 980 bis 1020 m lang
 * sind, auf 1000 m umgerechnet und auf ganze Sekunden gerundet. Erst ab 2 solchen Runden, sonst null.
 */
export function kmAusRunden(detail) {
  if (!istObjekt(detail)) return null;
  const dynamik = istObjekt(detail.lap_dynamics) ? detail.lap_dynamics : detailAktivitaet(detail)?.lap_dynamics;
  if (!istObjekt(dynamik) || !Array.isArray(dynamik.laps)) return null;
  const zeiten = dynamik.laps
    .filter((runde) => istObjekt(runde) && imBereich(runde.distance_m, RUNDE) && positiv(runde.duration_s) !== null)
    .map((runde) => Math.round((runde.duration_s * 1000) / runde.distance_m))
    .filter((sek) => imBereich(sek, PACE));
  if (zeiten.length < 2) return null;
  return { schnellsterSek: Math.min(...zeiten), langsamsterSek: Math.max(...zeiten) };
}

/** Ort aus dem Namen «<Ort> Laufen» oder «<Ort> Running», 2 bis 40 Zeichen, sonst null. */
export function ortAusName(name) {
  const treffer = /^(.+?)\s+(?:Laufen|Running)$/.exec(textVon(name));
  if (!treffer) return null;
  const ort = treffer[1].trim();
  const laenge = [...ort].length;
  return laenge >= ORT.von && laenge <= ORT.bis ? ort : null;
}

/** Abstand der Werte im Verlauf: 10 s, bei langen Trainings so gross, dass höchstens 1500 Werte kommen. */
export function abtastSekunden(dauerSek) {
  if (!istZahl(dauerSek) || dauerSek <= 0) return ABTASTEN_SEK;
  return Math.max(ABTASTEN_SEK, Math.ceil(dauerSek / HOECHSTENS_WERTE));
}

/**
 * Was die Antwort von «get_activity_stream» heisst:
 * - 'ok': ein Verlauf ist da
 * - 'ohne': es gibt keinen («no_stream», «no_data» oder keine Werte). Dann wird ohne Verlauf gespeichert.
 * - 'fehler': «stream_unavailable», ein Fehler, der vorbeigeht. Dann wird nicht gespeichert, damit
 *   die Auswertung nicht für immer ohne Verlauf bleibt.
 */
export function verlaufStatus(payload) {
  if (!istObjekt(payload)) return 'fehler';
  if (payload.status === 'stream_unavailable') return 'fehler';
  if (payload.status !== undefined && payload.status !== 'ok') return 'ohne';
  return istObjekt(payload.stream) && Array.isArray(payload.stream.samples) ? 'ok' : 'ohne';
}

const ZAHL = '(-?\\d+(?:\\.\\d+)?)';
const MUSTER = {
  t: new RegExp(`^t=${ZAHL}$`),
  hr: new RegExp(`^hr${ZAHL}$`),
  kmh: new RegExp(`^${ZAHL}km/h$`),
  pos: new RegExp(`^pos${ZAHL},${ZAHL}$`),
};

/** Eine Zeile «t=10 hr101 5.3km/h pos30.00000,-40.00000» → { t, puls, kmh, breite, laenge } (fehlend: null). */
function zeileLesen(zeile) {
  const wert = { t: null, puls: null, kmh: null, breite: null, laenge: null };
  if (typeof zeile !== 'string') return wert;
  for (const stueck of zeile.trim().split(/\s+/)) {
    let treffer = MUSTER.t.exec(stueck);
    if (treffer) wert.t = Number(treffer[1]);
    treffer = MUSTER.hr.exec(stueck);
    if (treffer) wert.puls = Number(treffer[1]);
    treffer = MUSTER.kmh.exec(stueck);
    if (treffer) wert.kmh = Number(treffer[1]);
    treffer = MUSTER.pos.exec(stueck);
    if (treffer) {
      wert.breite = Number(treffer[1]);
      wert.laenge = Number(treffer[2]);
    }
  }
  return wert;
}

/** Pace in s/km aus km/h. Unter 3 km/h oder ohne Wert: null. Ausserhalb 120 bis 1200 s/km: null. */
export function paceAusKmh(kmh) {
  if (!istZahl(kmh) || kmh < KMH_MINDESTENS) return null;
  const sek = Math.round(3600 / kmh);
  return imBereich(sek, PACE) ? sek : null;
}

const gueltigeZahl = (liste) => liste.filter((x) => x !== null).length;

/**
 * Verlauf und Strecke aus «get_activity_stream». Jede Zeile kommt an die Stelle t / Abstand. Fehlt ein
 * Wert in einer Zeile, steht dort null. Puls ausserhalb 30 bis 230: null. Pace und Strecke nur bei
 * einem Lauf. Eine Kurve braucht mindestens 2 gültige Werte, die Strecke 2 Punkte.
 * Ergebnis: { verlauf: { abstandSek, puls?, pace? } | null, strecke: { breite, laenge } | null }.
 * @param {unknown} payload
 * @param {{ lauf: boolean, abstandSek: number }} optionen abstandSek ist der verlangte Abstand
 */
export function verlaufLesen(payload, { lauf, abstandSek }) {
  const leer = { verlauf: null, strecke: null };
  if (verlaufStatus(payload) !== 'ok') return leer;
  const { stream } = payload;
  const abstand = imBereich(stream.sample_interval_seconds, { von: 1, bis: 3600 }) ? stream.sample_interval_seconds : abstandSek;
  const puls = [];
  const pace = [];
  const breite = [];
  const laenge = [];
  for (const zeile of stream.samples) {
    const wert = zeileLesen(zeile);
    if (wert.t === null || wert.t < 0) continue;
    const stelle = Math.round(wert.t / abstand);
    if (stelle >= HOECHSTENS_WERTE) break;
    while (puls.length <= stelle) {
      puls.push(null);
      pace.push(null);
    }
    puls[stelle] = imBereich(wert.puls, PULS) ? Math.round(wert.puls) : null;
    pace[stelle] = paceAusKmh(wert.kmh);
    if (lauf && imBereich(wert.breite, { von: -85, bis: 85 }) && imBereich(wert.laenge, { von: -180, bis: 180 })
      && breite.length < HOECHSTENS_WERTE) {
      breite.push(wert.breite);
      laenge.push(wert.laenge);
    }
  }
  const verlauf = { abstandSek: abstand };
  if (gueltigeZahl(puls) >= 2) verlauf.puls = puls;
  if (lauf && gueltigeZahl(pace) >= 2) verlauf.pace = pace;
  return {
    verlauf: verlauf.puls || verlauf.pace ? verlauf : null,
    strecke: breite.length >= 2 ? { breite, laenge } : null,
  };
}

/** Puls- oder Pacebereich eines Schritts: nur mit von < bis, beide Zahlen. Sonst null. */
function zielBereich(von, bis) {
  return istZahl(von) && istZahl(bis) && von < bis ? { von, bis } : null;
}

/**
 * Ziel eines Schritts: { puls?, pace? } oder null. Auch eine geschätzte Pace wird ein Ziel: Can sieht
 * den Bereich im Plan, darum gehört er in die Kurve (Entscheid von Can, «geschaetzt» zählt hier nicht).
 */
function schrittZiel(schritt) {
  const ziel = {};
  const puls = istObjekt(schritt.puls) ? zielBereich(schritt.puls.von, schritt.puls.bis) : null;
  if (puls) ziel.puls = puls;
  const pace = istObjekt(schritt.pace) ? zielBereich(schritt.pace.vonSek, schritt.pace.bisSek) : null;
  if (pace) ziel.pace = { vonSek: pace.von, bisSek: pace.bis };
  return Object.keys(ziel).length > 0 ? ziel : null;
}

/**
 * Schritt, für den das Ziel gilt, und das Ziel (Spec 008, Abschnitt 4), oder null.
 * Genommen wird der längste Schritt der Einheit: eigene Dauer × Runden, Pausen zählen nicht, Teile
 * werden nicht gelesen. Er muss mindestens die Hälfte von `dauerMin` dauern. Ohne gültige
 * `dauerMin`, ohne Puls- oder Pacebereich im Schritt und bei gleich langen Schritten mit
 * verschiedenen Zielen gibt es kein Ziel.
 * @param {object} einheit Einheit aus dem Plan, wie im Datenspeicher (ungeprüft)
 * @returns {{ schritt: object, gesamtSek: number, ziel: { puls?, pace? } } | null}
 */
export function zielBestimmen(einheit) {
  if (!istObjekt(einheit) || !istZahl(einheit.dauerMin) || einheit.dauerMin <= 0) return null;
  if (!Array.isArray(einheit.schritte)) return null;
  const kandidaten = einheit.schritte.filter(istObjekt).map((schritt) => {
    const dauer = dauerSekunden(schritt);
    return dauer === null ? null : { schritt, gesamtSek: dauer * (ganz(schritt.runden) ?? 1) };
  }).filter(Boolean);
  if (kandidaten.length === 0) return null;
  const laengste = Math.max(...kandidaten.map((k) => k.gesamtSek));
  if (laengste < (einheit.dauerMin * 60) / 2) return null;
  const gleich = kandidaten.filter((k) => k.gesamtSek === laengste);
  const ziele = gleich.map((k) => JSON.stringify(schrittZiel(k.schritt)));
  if (new Set(ziele).size > 1) return null;
  const ziel = schrittZiel(gleich[0].schritt);
  return ziel === null ? null : { ...gleich[0], ziel };
}

/**
 * Das Dokument für «auswertung/<datum>_<id>» nach Spec 007, dazu `quelleId` und `coachStand: "offen"`.
 * Nur geprüfte Werte. Ob es gespeichert wird, entscheidet danach auswertungPruefen.
 * - einheit: Einheit aus dem Plan (ungeprüft), für `datum`, `id` und die Kennung
 * - gemacht: was Can gemacht hat, die Einheit oder ihr Ausweichtraining (Titel und Ziel)
 * - aktivitaet: Eintrag aus aktivitaetenLesen, art: aus artAusDetail
 * - teile: Ergebnis von verlaufLesen, jetzt: Date
 */
export function auswertungBauen({
  einheit, gemacht = einheit, aktivitaet, detail, art, teile = { verlauf: null, strecke: null }, jetzt,
}) {
  const dokument = {
    schema: AUSWERTUNG_SCHEMA,
    datum: einheit.datum,
    einheitId: einheit.id,
    titel: textVon(gemacht?.titel) || textVon(einheit.titel),
    art,
    quelle: 'garmin',
    quelleId: aktivitaet.id,
    erstellt: jetzt.toISOString(),
    dauerSek: aktivitaet.dauerSek,
    coachStand: 'offen',
  };
  if (art === 'lauf') {
    const ort = ortAusName(aktivitaet.name);
    if (ort !== null) dokument.ort = ort;
  }
  // Nur Werte in den Grenzen von Spec 007: Was ungültig wäre, kommt gar nicht ins Dokument
  const distanz = aktivitaet.distanzM === null ? null : Math.round(aktivitaet.distanzM);
  if (imBereich(distanz, { von: 1, bis: DISTANZ_HOECHSTENS })) dokument.distanzM = distanz;
  const pace = aktivitaet.paceMin === null ? null : Math.round(aktivitaet.paceMin * 60);
  if (imBereich(pace, PACE)) dokument.paceSek = pace;
  const schnitt = aktivitaet.pulsSchnitt === null ? null : Math.round(aktivitaet.pulsSchnitt);
  if (imBereich(schnitt, PULS)) {
    dokument.puls = { schnitt };
    const max = aktivitaet.pulsMax === null ? null : Math.round(aktivitaet.pulsMax);
    if (imBereich(max, PULS) && max >= schnitt) dokument.puls.max = max;
  }
  const ziel = zielBestimmen(gemacht);
  if (ziel !== null) dokument.ziel = ziel.ziel;
  const zonen = zonenAusUhr(detail);
  if (zonen !== null) dokument.zonen = zonen;
  if (art === 'lauf') {
    const km = kmAusRunden(detail);
    if (km !== null) dokument.km = km;
  }
  if (teile.verlauf !== null) dokument.verlauf = teile.verlauf;
  if (teile.strecke !== null) dokument.strecke = teile.strecke;
  return dokument;
}
