// Regeln für die Auswertung nach dem Training (Spec 007, Abschnitte 1 und 2, Aufbau der Daten).
// Reine Funktionen, ohne Oberfläche und ohne Datenspeicher.
//
// Prüfen: Ein Dokument aus «auswertung» wird nie verändert. Ungültige Teile fallen einzeln weg.
// Ohne gültiges datum, einheitId oder dauerSek gibt es keine Auswertung.
// Rechnen: Die App rechnet nichts selbst aus. Fehlt ein Wert, fehlt er auch auf der Seite,
// nie steht 0 oder «–» dafür. Die Kurven (7-4) rechnet kurve.js, die Karte (7-5) kartenbild.js.
import { datumMitMonat, istDatum } from './datum.js';
import { BIS, NBSP, minuteSekunde, zahlText } from './format.js';
import { streckePruefen } from './kartenbild.js';
import { PACE_KURVE, PULS_KURVE, kurveBestimmen } from './kurve.js';
import { istObjekt, istZahl, textVon } from './schritt.js';
import { kennungPruefen } from './uebung.js';

export const AUSWERTUNG_SCHEMA = 1;
export const AUSWERTUNG_ARTEN = ['lauf', 'kraft', 'kurs', 'geraet', 'anderes'];
/** Stand des Texts vom Coach (Spec 008, Abschnitt 5). Ohne Feld: von Hand eingetragen. */
export const COACH_STAENDE = ['offen', 'fertig', 'ohne'];
export const AUSWERTUNG_ANSEHEN = 'Auswertung ansehen';
export const AUSWERTUNG_SCHLIESSEN = 'Auswertung schliessen';
export const AUSWERTUNG_LADEFEHLER = 'Die Auswertung lässt sich gerade nicht laden.';
export const ZONEN_TITEL = 'Herzfrequenzzonen';
export const COACH_TITEL = 'Dein Coach';
export const PULS_TITEL = 'Puls';
export const PACE_TITEL = 'Pace';
/** Zeit einer Zone ohne Zeit: Die Spec verlangt hier «–» (kein fehlender Messwert). */
export const ZONE_OHNE_ZEIT = '–';

const DAUER_HOECHSTENS = 86400;
const DISTANZ_HOECHSTENS = 300000;
const PULS = { von: 30, bis: 230 };
const PACE = { von: 120, bis: 1200 };
const COACH_ABSAETZE = 3;
const COACH_ZEICHEN = 400;
const ABSTAND = { von: 1, bis: 3600 };

const imBereich = (x, { von, bis }) => istZahl(x) && x >= von && x <= bis;

/** Schlüssel im Datenspeicher, zum Beispiel «auswertung/2026-12-28_erfunden-schwelle», oder null. */
export function auswertungSchluessel(datum, id) {
  const kennung = kennungPruefen(id);
  return istDatum(datum) && kennung !== null ? `auswertung/${datum}_${kennung}` : null;
}

/** Text oder null, wenn er leer ist. */
const textOderNull = (x) => {
  const text = textVon(x);
  return text === '' ? null : text;
};

/**
 * Die fünf Zonen oder null. Nur, wenn alle fünf da und gültig sind: Nummern 1 bis 5 je einmal,
 * von und bis ganze Zahlen 30 bis 230, bis mindestens von, aufsteigend ohne Überschneidung,
 * sek 0 bis 86 400. bis fehlt nur bei Zone 5. Sind alle sek 0, fehlt der Teil.
 * Ergebnis aufsteigend nach Zone: [{ zone, von, bis (Zahl oder null), sek }].
 */
export function zonenPruefen(zonen) {
  if (!Array.isArray(zonen) || zonen.length !== 5) return null;
  const nachNummer = new Map();
  for (const zone of zonen) {
    if (!istObjekt(zone) || !Number.isInteger(zone.zone) || zone.zone < 1 || zone.zone > 5) return null;
    if (nachNummer.has(zone.zone)) return null;
    nachNummer.set(zone.zone, zone);
  }
  const puls = (x) => Number.isInteger(x) && imBereich(x, PULS);
  const geprueft = [];
  for (let nummer = 1; nummer <= 5; nummer += 1) {
    const zone = nachNummer.get(nummer);
    if (!puls(zone.von) || !imBereich(zone.sek, { von: 0, bis: DAUER_HOECHSTENS })) return null;
    const ohneBis = zone.bis === undefined || zone.bis === null;
    if (ohneBis && nummer !== 5) return null;
    if (!ohneBis && (!puls(zone.bis) || zone.bis < zone.von)) return null;
    const vorher = geprueft.at(-1);
    if (vorher && zone.von <= vorher.bis) return null;
    geprueft.push({ zone: nummer, von: zone.von, bis: ohneBis ? null : zone.bis, sek: zone.sek });
  }
  return geprueft.some((zone) => zone.sek > 0) ? geprueft : null;
}

/** 1 bis 3 Absätze, je nicht leer und höchstens 400 Zeichen. Sonst null: lieber kein Coach als ein halber. */
export function coachPruefen(coach) {
  if (!Array.isArray(coach) || coach.length === 0 || coach.length > COACH_ABSAETZE) return null;
  const absaetze = coach.map(textOderNull);
  if (absaetze.some((absatz) => absatz === null || [...absatz].length > COACH_ZEICHEN)) return null;
  return absaetze;
}

/** Zielbereich { von, bis } mit von kleiner als bis, beide im Bereich, sonst null. */
function zielBereich(von, bis, bereich) {
  return imBereich(von, bereich) && imBereich(bis, bereich) && von < bis ? { von, bis } : null;
}

/** Ziel für Puls und Pace: { puls, pace }, jedes { von, bis } oder null. Pace in s/km, von ist schneller. */
export function zielPruefen(ziel) {
  const z = istObjekt(ziel) ? ziel : {};
  const puls = istObjekt(z.puls) ? zielBereich(z.puls.von, z.puls.bis, PULS) : null;
  const pace = istObjekt(z.pace) ? zielBereich(z.pace.vonSek, z.pace.bisSek, PACE) : null;
  return { puls, pace };
}

/**
 * Schnellster und langsamster km: { schnellsterSek, langsamsterSek }, je Zahl oder null.
 * Ist der schnellste langsamer als der langsamste, stimmt etwas nicht: dann beide null.
 */
export function kmPruefen(km) {
  if (!istObjekt(km)) return { schnellsterSek: null, langsamsterSek: null };
  const schnellster = imBereich(km.schnellsterSek, PACE) ? km.schnellsterSek : null;
  const langsamster = imBereich(km.langsamsterSek, PACE) ? km.langsamsterSek : null;
  if (schnellster !== null && langsamster !== null && schnellster > langsamster) return { schnellsterSek: null, langsamsterSek: null };
  return { schnellsterSek: schnellster, langsamsterSek: langsamster };
}

/** Verlauf: { abstandSek, puls, pace } mit den Listen aus den Daten (die Werte prüft kurve.js), oder null. */
function verlaufPruefen(verlauf) {
  if (!istObjekt(verlauf) || !imBereich(verlauf.abstandSek, ABSTAND)) return null;
  return {
    abstandSek: verlauf.abstandSek,
    puls: Array.isArray(verlauf.puls) ? verlauf.puls : null,
    pace: Array.isArray(verlauf.pace) ? verlauf.pace : null,
  };
}

/**
 * Prüft ein Dokument aus «auswertung».
 * - { zustand: 'zu-neu' }: höheres schema. Es wird ignoriert (gilt wie keine Auswertung).
 * - { zustand: 'unlesbar' }: kein Objekt, schema nicht 1, ungültiges datum, einheitId oder dauerSek,
 *   oder datum und einheitId passen nicht genau zum Schlüssel.
 * - { zustand: 'ok', auswertung }: { datum, einheitId, titel, ort, art, quelle, dauerSek, distanzM,
 *   paceSek, pulsSchnitt, pulsMax, zonen, coach, ziel, km, verlauf, strecke, quelleId, coachStand }.
 *   quelleId ist die Kennung bei Garmin (Ziffern), coachStand «offen», «fertig» oder «ohne» (Spec 008).
 *   Fehlt ein Teil oder ist
 *   er ungültig, ist er null. puls.max unter puls.schnitt stimmt nicht und fällt weg.
 * Unbekannte Felder werden ignoriert.
 * @param {unknown} daten
 * @param {string} schluessel zum Beispiel «auswertung/2026-12-28_erfunden-schwelle»
 */
export function auswertungPruefen(daten, schluessel) {
  if (!istObjekt(daten)) return { zustand: 'unlesbar' };
  if (Number.isInteger(daten.schema) && daten.schema > AUSWERTUNG_SCHEMA) return { zustand: 'zu-neu' };
  if (daten.schema !== AUSWERTUNG_SCHEMA) return { zustand: 'unlesbar' };
  const einheitId = kennungPruefen(daten.einheitId);
  if (!istDatum(daten.datum) || einheitId === null) return { zustand: 'unlesbar' };
  if (auswertungSchluessel(daten.datum, einheitId) !== schluessel) return { zustand: 'unlesbar' };
  if (!imBereich(daten.dauerSek, { von: 1, bis: DAUER_HOECHSTENS })) return { zustand: 'unlesbar' };
  const puls = istObjekt(daten.puls) ? daten.puls : {};
  const pulsSchnitt = imBereich(puls.schnitt, PULS) ? puls.schnitt : null;
  const pulsMax = imBereich(puls.max, PULS) && (pulsSchnitt === null || puls.max >= pulsSchnitt) ? puls.max : null;
  return {
    zustand: 'ok',
    auswertung: {
      datum: daten.datum,
      einheitId,
      titel: textOderNull(daten.titel),
      ort: textOderNull(daten.ort),
      art: AUSWERTUNG_ARTEN.includes(daten.art) ? daten.art : null,
      quelle: textOderNull(daten.quelle),
      dauerSek: daten.dauerSek,
      distanzM: istZahl(daten.distanzM) && daten.distanzM > 0 && daten.distanzM <= DISTANZ_HOECHSTENS ? daten.distanzM : null,
      paceSek: imBereich(daten.paceSek, PACE) ? daten.paceSek : null,
      pulsSchnitt,
      pulsMax,
      zonen: zonenPruefen(daten.zonen),
      coach: coachPruefen(daten.coach),
      ziel: zielPruefen(daten.ziel),
      km: kmPruefen(daten.km),
      verlauf: verlaufPruefen(daten.verlauf),
      strecke: streckePruefen(daten.strecke),
      quelleId: typeof daten.quelleId === 'string' && /^\d{1,20}$/.test(daten.quelleId) ? daten.quelleId : null,
      coachStand: COACH_STAENDE.includes(daten.coachStand) ? daten.coachStand : null,
    },
  };
}

/**
 * Dauer der Auswertung in Teilen: auf ganze Minuten gerundet, unter 60 Minuten «50» und «min»,
 * ab 60 «1:12» und «h». 3590 s → «1:00 h». Nie «0 min»: Unter 30 s steht «1 min» (eigene Auslegung).
 * `zeitText` aus format.js bleibt für Übungen.
 */
export function dauerTeile(sekunden) {
  const minuten = Math.max(1, Math.round(sekunden / 60));
  if (minuten < 60) return { zahl: String(minuten), einheit: 'min' };
  return { zahl: `${Math.floor(minuten / 60)}:${String(minuten % 60).padStart(2, '0')}`, einheit: 'h' };
}

/** Dauer als Text, zum Beispiel «50 min» oder «1:15 h». Auch für «geplant waren …». */
export function auswertungDauerText(sekunden) {
  const { zahl, einheit } = dauerTeile(sekunden);
  return `${zahl}${NBSP}${einheit}`;
}

/** Distanz in km mit einer Nachkommastelle, ohne Einheit: 8026 → «8,0». Rundet es auf 0,0: null. */
export function distanzKmText(meter) {
  if (!istZahl(meter) || meter <= 0) return null;
  const km = Math.round(meter / 100) / 10;
  return km > 0 ? zahlText(km, 1) : null;
}

/** Zeit einer Zone: 1680 → «28:00 min», auch über einer Stunde: 4500 → «75:00 min». 0 → null. */
export function zonenZeitText(sekunden) {
  if (!istZahl(sekunden) || Math.round(sekunden) <= 0) return null;
  return `${minuteSekunde(sekunden)}${NBSP}min`;
}

/** Pulsbereich einer Zone: «132–166», Zone 5 ohne bis «ab 181». */
export function zonenBereichText({ von, bis }) {
  return bis === null ? `ab${NBSP}${von}` : `${von}${BIS}${bis}`;
}

/** Zeilen der Zonen, Zone 5 oben. anteil in Prozent der Zeit in allen Zonen (für den Balken). */
function zonenZeilen(zonen) {
  if (zonen === null) return null;
  const summe = zonen.reduce((s, zone) => s + zone.sek, 0);
  return [...zonen].reverse().map((zone) => {
    const zeit = zonenZeitText(zone.sek);
    return {
      name: `Zone${NBSP}${zone.zone}`,
      bereich: zonenBereichText(zone),
      zeit: zeit ?? ZONE_OHNE_ZEIT,
      ohneZeit: zeit === null,
      anteil: zeit === null ? 0 : Math.round((zone.sek / summe) * 1000) / 10,
    };
  });
}

/** Die wichtigsten Zahlen: Dauer, Distanz, Pace, Puls. Pace nur bei art «lauf» und mit Distanz. */
function zahlenBestimmen(auswertung) {
  const dauer = dauerTeile(auswertung.dauerSek);
  const zahlen = [{ gross: dauer.zahl, klein: dauer.einheit, vorlesen: `Dauer ${dauer.zahl} ${dauer.einheit}` }];
  const km = distanzKmText(auswertung.distanzM);
  if (km !== null) {
    zahlen.push({ gross: km, klein: 'km', vorlesen: `Distanz ${km} km` });
    if (auswertung.art === 'lauf' && auswertung.paceSek !== null) {
      const pace = minuteSekunde(auswertung.paceSek);
      zahlen.push({ gross: pace, klein: '/km', vorlesen: `Pace ${pace} pro km` });
    }
  }
  if (auswertung.pulsSchnitt !== null) {
    const puls = String(Math.round(auswertung.pulsSchnitt));
    zahlen.push({ gross: puls, klein: 'bpm Puls', vorlesen: `Puls im Schnitt ${puls} bpm` });
  }
  return zahlen;
}

const bpm = (zahl) => `${Math.round(zahl)}${NBSP}bpm`;
const proKm = (sek) => `${minuteSekunde(sek)}${NBSP}/km`;
const proKmVorlesen = (sek) => `${minuteSekunde(sek)} pro km`;

/**
 * Puls (Spec 007, Abschnitt 2, Punkt 4): Kurve über die ganze Dauer mit Zielbereich, darunter
 * «Höchster Puls». Ohne 2 gültige Werte fehlt der ganze Teil. Der Satz für Vorlesegeräte nimmt
 * Schnitt und Höchstwert aus den Daten, nie aus der Kurve.
 */
function pulsTeil(auswertung) {
  const { verlauf, ziel } = auswertung;
  if (!verlauf?.puls) return null;
  const kurve = kurveBestimmen(verlauf.puls, ziel.puls, PULS_KURVE, verlauf.abstandSek);
  if (kurve === null) return null;
  const satz = ['Pulsverlauf.'];
  if (auswertung.pulsSchnitt !== null) satz.push(`Im Schnitt ${Math.round(auswertung.pulsSchnitt)} bpm.`);
  if (auswertung.pulsMax !== null) satz.push(`Höchster Puls ${Math.round(auswertung.pulsMax)} bpm.`);
  if (ziel.puls) satz.push(`Ziel ${ziel.puls.von} bis ${ziel.puls.bis} bpm.`);
  return {
    art: 'puls',
    titel: PULS_TITEL,
    zielText: ziel.puls ? `Ziel ${ziel.puls.von}${BIS}${bpm(ziel.puls.bis)}` : null,
    kurve,
    unten: auswertung.pulsMax === null ? null : `Höchster Puls ${bpm(auswertung.pulsMax)}`,
    vorlesen: satz.join(' '),
  };
}

/**
 * Pace (Punkt 6): nur bei art «lauf». Oben ist schneller, Zielbereich grau dahinter, darunter
 * schnellster und langsamster km aus den Daten. Nie km/h. Stehzeiten (null) bleiben ohne Punkt.
 */
function paceTeil(auswertung) {
  const { verlauf, ziel, km } = auswertung;
  if (auswertung.art !== 'lauf' || !verlauf?.pace) return null;
  const kurve = kurveBestimmen(verlauf.pace, ziel.pace, PACE_KURVE, verlauf.abstandSek, { schnellOben: true });
  if (kurve === null) return null;
  const kmTeile = [];
  // Mit «/km» wie überall (Leitsatz 11, nach dem Design-Review; die Spec zeigt den Satz ohne)
  if (km.schnellsterSek !== null) kmTeile.push(`Schnellster km ${proKm(km.schnellsterSek)}`);
  if (km.langsamsterSek !== null) {
    kmTeile.push(`${kmTeile.length > 0 ? 'langsamster' : 'Langsamster'} km ${proKm(km.langsamsterSek)}`);
  }
  const satz = ['Paceverlauf, oben ist schneller.'];
  if (auswertung.paceSek !== null) satz.push(`Im Schnitt ${proKmVorlesen(auswertung.paceSek)}.`);
  if (km.schnellsterSek !== null) satz.push(`Schnellster Kilometer ${proKmVorlesen(km.schnellsterSek)}.`);
  if (ziel.pace) satz.push(`Ziel ${minuteSekunde(ziel.pace.von)} bis ${proKmVorlesen(ziel.pace.bis)}.`);
  return {
    art: 'pace',
    titel: PACE_TITEL,
    zielText: ziel.pace ? `Ziel ${minuteSekunde(ziel.pace.von)}${BIS}${proKm(ziel.pace.bis)}` : null,
    kurve,
    unten: kmTeile.length > 0 ? kmTeile.join(' · ') : null,
    vorlesen: satz.join(' '),
  };
}

/** Karte (Punkt 3): nur mit gültiger Strecke. Was gezeichnet wird, rechnet kartenbild.js. */
function karteTeil(auswertung) {
  if (auswertung.strecke === null) return null;
  const km = distanzKmText(auswertung.distanzM);
  return { punkte: auswertung.strecke, distanzVorlesen: km === null ? null : `${km} km` };
}

/**
 * Soll «geplant waren …» stehen? Nur mit Dauer im Plan. Mit Feedback entscheidet dessen «ausweich»:
 * Ausweichtraining → nein. Ohne Feedback (auch solange es lädt oder nicht lädt) ist unbekannt, ob
 * das Ausweichtraining gemacht wurde: Hat die Einheit eins, fällt es weg (sonst stünde vielleicht
 * die Dauer des Kurses da). Eigene Auslegung nach dem Trainings-Review.
 */
function geplantText(einheit, bestehend) {
  if (!istZahl(einheit?.dauerMin) || einheit.dauerMin <= 0) return null;
  if (istObjekt(bestehend)) {
    if (bestehend.ausweich === true) return null;
  } else if (istObjekt(einheit.ausweich)) {
    return null;
  }
  return `geplant waren ${auswertungDauerText(einheit.dauerMin * 60)}`;
}

/**
 * Was die Anzeige zu einer geprüften Auswertung zeigt, in der Reihenfolge der Spec.
 * - auswertung: aus auswertungPruefen
 * - einheit: geprüfte Einheit aus dem Plan (für Titel und «geplant waren»)
 * - bestehend: gespeicherte Rückmeldung oder null
 * Ergebnis in der Reihenfolge der Seite: { titel, ortGeplant: [Texte], zahlen: [{ gross, klein, vorlesen }],
 *   karte, puls, zonen: [{ name, bereich, zeit, ohneZeit, anteil }] | null, pace,
 *   coach: { absaetze, herkunft } | null }.
 * karte: { punkte, distanzVorlesen } | null. puls, pace: { art, titel, zielText, kurve, unten, vorlesen } | null.
 * Titel: der der Auswertung, sonst der aus dem Plan. Herkunft nur bei quelle «garmin».
 */
export function auswertungAnzeigeBestimmen({ auswertung, einheit = null, bestehend = null }) {
  const ortGeplant = [auswertung.ort, geplantText(einheit, bestehend)].filter((text) => text !== null);
  const herkunft = auswertung.quelle === 'garmin' ? `Aus deinen Garmin-Daten vom ${datumMitMonat(auswertung.datum)}` : null;
  return {
    titel: auswertung.titel ?? (textVon(einheit?.titel) || null),
    ortGeplant,
    zahlen: zahlenBestimmen(auswertung),
    karte: karteTeil(auswertung),
    puls: pulsTeil(auswertung),
    zonen: zonenZeilen(auswertung.zonen),
    pace: paceTeil(auswertung),
    coach: auswertung.coach === null ? null : { absaetze: auswertung.coach, herkunft },
  };
}

/**
 * Kann diese Einheit eine Auswertung haben? Nicht bei «Ruhe», an kommenden Tagen, ohne gültige id
 * oder wenn die id am Tag doppelt ist. Gibt den Schlüssel zurück oder null.
 */
export function auswertungMoeglich({ einheit, tagIso, heuteIso, doppelt = new Set() }) {
  if (!istObjekt(einheit) || typeof tagIso !== 'string' || typeof heuteIso !== 'string' || tagIso > heuteIso) return null;
  if (einheit.art === 'ruhe') return null;
  const id = kennungPruefen(einheit.id);
  if (id === null || doppelt.has(id)) return null;
  return auswertungSchluessel(tagIso, id);
}

/**
 * Die geprüfte Auswertung einer Einheit im Stand der Seite, oder null.
 * - stand: { zustand: 'laden' | 'fehler' } oder { zustand: 'da', daten: [{ schluessel, daten }] }
 * Unlesbares und zu Neues zählt wie keine Auswertung.
 */
export function auswertungFuerEinheit({ einheit, tagIso, heuteIso, doppelt, stand }) {
  const schluessel = auswertungMoeglich({ einheit, tagIso, heuteIso, doppelt });
  if (schluessel === null || stand?.zustand !== 'da' || !Array.isArray(stand.daten)) return null;
  const eintrag = stand.daten.filter((e) => istObjekt(e) && e.schluessel === schluessel).at(-1);
  if (eintrag === undefined) return null;
  const geprueft = auswertungPruefen(eintrag.daten, schluessel);
  return geprueft.zustand === 'ok' ? geprueft.auswertung : null;
}

/** true, wenn am Tag «Die Auswertung lässt sich gerade nicht laden.» steht: Ladefehler und eine Einheit, die eine haben könnte. */
export function auswertungLadefehlerZeigen({ einheiten, tagIso, heuteIso, doppelt, stand }) {
  if (stand?.zustand !== 'fehler' || !Array.isArray(einheiten)) return false;
  return einheiten.some((einheit) => auswertungMoeglich({ einheit, tagIso, heuteIso, doppelt }) !== null);
}
