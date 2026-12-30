// Karte der Strecke (Spec 007, Abschnitt 3, Teil 7-5). Reine Funktionen ohne Oberfläche.
//
// Die Strecke wird nach Web Mercator (EPSG:3857) umgerechnet, wie die gespeicherten Kartenbilder.
// Genommen wird das kleinste Gebiet, in dem die ganze Strecke liegt. Der Ausschnitt hat das feste
// Verhältnis 350 zu 260, auf jeder Seite mindestens 10 % Rand, und ist nie stärker vergrössert
// als 2 CSS-Pixel pro Bildpunkt. Die App lädt nie Karten von fremden Servern: Ein Bild gilt nur
// als relativer Pfad «kartenbilder/<name>.jpg» oder «.png» im Artefakt.
import { istObjekt, istZahl, textVon } from './schritt.js';

/** Grösse der Karte im SVG (viewBox), wie in der Vorlage der Spec. */
export const KARTE_BREITE = 350;
export const KARTE_HOEHE = 260;
export const KARTEN_SCHEMA = 1;
/** Höchstens so viele Punkte pro Strecke. */
export const STRECKE_PUNKTE_HOECHSTENS = 1500;
/** Liegt das Ende näher als so viele Meter am Start, steht «Start und Ziel». */
export const START_ZIEL_METER = 200;

/** Erdradius für Web Mercator (EPSG:3857), in Metern. */
const R = 6378137;
/** Mittlerer Erdradius für Abstände auf der Erde (Haversine), in Metern. */
const R_ERDE = 6371008.8;
const RAND_ANTEIL = 0.1;
/** Grösste Breite der Karte auf der Seite in CSS-Pixeln (stil.css, .karte). Für sie gilt die 2-fach-Grenze. */
export const KARTE_ANZEIGE_HOECHSTENS = 520;
const VERGROESSERUNG_HOECHSTENS = 2;
/** Ohne Bild ist der Ausschnitt mindestens so breit (eigene Auslegung, damit ein kurzer Weg nicht riesig wird). */
const OHNE_BILD_BREITE_MIN = 400;
const BILD_FORM = /^kartenbilder\/[a-z0-9-]+\.(jpg|png)$/;
const PIXEL = { von: 100, bis: 8000 };

const grad = (x) => (x * Math.PI) / 180;

/** Ort nach Web Mercator: { x, y } in Metern. Osten und Norden sind positiv. */
export function mercator(breite, laenge) {
  return { x: R * grad(laenge), y: R * Math.log(Math.tan(Math.PI / 4 + grad(breite) / 2)) };
}

/**
 * Prüft die Strecke einer Auswertung: zwei gleich lange Listen mit höchstens 1500 Punkten.
 * Ein Punkt fällt weg, wenn seine Breite (−85 bis 85) oder Länge (−180 bis 180) ungültig ist.
 * Unter 2 Punkten, bei ungleich langen Listen oder zu vielen Punkten: null.
 * @returns {{ breite: number, laenge: number }[] | null}
 */
export function streckePruefen(strecke) {
  if (!istObjekt(strecke) || !Array.isArray(strecke.breite) || !Array.isArray(strecke.laenge)) return null;
  const { breite, laenge } = strecke;
  if (breite.length !== laenge.length || breite.length > STRECKE_PUNKTE_HOECHSTENS) return null;
  const punkte = [];
  for (let i = 0; i < breite.length; i += 1) {
    const b = breite[i];
    const l = laenge[i];
    if (istZahl(b) && istZahl(l) && b >= -85 && b <= 85 && l >= -180 && l <= 180) punkte.push({ breite: b, laenge: l });
  }
  return punkte.length >= 2 ? punkte : null;
}

/**
 * Prüft ein Dokument aus «karten». Gibt { kennung, bild, breitePx, hoehePx, quelle, gebiet } zurück
 * oder null, dann gibt es dieses Bild nicht. Ohne Quelle kein Bild: Sie steht immer unter der Karte.
 * @param {unknown} daten
 * @param {string} kennung zum Beispiel «erfunden-atlantik»
 */
export function kartePruefen(daten, kennung) {
  if (!istObjekt(daten) || daten.schema !== KARTEN_SCHEMA || typeof kennung !== 'string' || kennung === '') return null;
  if (typeof daten.bild !== 'string' || !BILD_FORM.test(daten.bild)) return null;
  const pixel = (x) => Number.isInteger(x) && x >= PIXEL.von && x <= PIXEL.bis;
  if (!pixel(daten.breitePx) || !pixel(daten.hoehePx)) return null;
  const quelle = textVon(daten.quelle);
  if (quelle === '') return null;
  const g = daten.gebiet;
  if (!istObjekt(g) || ![g.west, g.sued, g.ost, g.nord].every(istZahl)) return null;
  if (!(g.west < g.ost) || !(g.sued < g.nord)) return null;
  return {
    kennung,
    bild: daten.bild,
    breitePx: daten.breitePx,
    hoehePx: daten.hoehePx,
    quelle,
    gebiet: { west: g.west, sued: g.sued, ost: g.ost, nord: g.nord },
  };
}

/**
 * Geprüfte Karten aus dem Datenspeicher, nach Kennung sortiert.
 * @param {{ schluessel: string, daten: unknown }[]} eintraege zum Beispiel «karten/erfunden-atlantik»
 */
export function kartenPruefen(eintraege) {
  if (!Array.isArray(eintraege)) return [];
  return eintraege
    .filter((e) => istObjekt(e) && typeof e.schluessel === 'string' && e.schluessel.startsWith('karten/'))
    .map((e) => kartePruefen(e.daten, e.schluessel.slice('karten/'.length)))
    .filter((karte) => karte !== null)
    .sort((a, b) => (a.kennung < b.kennung ? -1 : a.kennung > b.kennung ? 1 : 0));
}

/** Rechteck um Punkte in Mercator-Metern. */
function umriss(meter) {
  const xs = meter.map((p) => p.x);
  const ys = meter.map((p) => p.y);
  return { west: Math.min(...xs), ost: Math.max(...xs), sued: Math.min(...ys), nord: Math.max(...ys) };
}

const flaeche = ({ west, ost, sued, nord }) => (ost - west) * (nord - sued);

/**
 * Das kleinste Gebiet, in dem die ganze Strecke liegt; bei gleich grossen das erste nach Kennung.
 * Liegt ein Punkt ausserhalb aller Gebiete: null (dann steht die Linie allein).
 * @param {{ breite: number, laenge: number }[]} punkte geprüft
 * @param {ReturnType<typeof kartePruefen>[]} karten geprüft, nach Kennung sortiert
 */
export function karteWaehlen(punkte, karten) {
  const meter = punkte.map((p) => mercator(p.breite, p.laenge));
  const u = umriss(meter);
  let beste = null;
  for (const karte of karten) {
    const g = karte.gebiet;
    if (u.west < g.west || u.ost > g.ost || u.sued < g.sued || u.nord > g.nord) continue;
    if (beste === null || flaeche(g) < flaeche(beste.gebiet)) beste = karte;
  }
  return beste;
}

/**
 * Ausschnitt in Mercator-Metern: { west, ost, sued, nord }. Rechteck um die Strecke, auf jeder
 * Seite mindestens 10 % Rand, auf 350 zu 260 erweitert. Mit Bild nie mehr als 2 CSS-Pixel pro
 * Bildpunkt, auch bei der grössten Breite der Karte (520 px). Ohne Bild mindestens 400 m breit.
 */
export function ausschnittBestimmen(punkte, karte = null) {
  const u = umriss(punkte.map((p) => mercator(p.breite, p.laenge)));
  // Die Strecke füllt höchstens 80 % der Breite und der Höhe
  let breite = (u.ost - u.west) / (1 - 2 * RAND_ANTEIL);
  let hoehe = (u.nord - u.sued) / (1 - 2 * RAND_ANTEIL);
  const verhaeltnis = KARTE_BREITE / KARTE_HOEHE;
  if (breite / verhaeltnis < hoehe) breite = hoehe * verhaeltnis;
  else hoehe = breite / verhaeltnis;
  const breiteMin = karte
    ? (KARTE_ANZEIGE_HOECHSTENS * ((karte.gebiet.ost - karte.gebiet.west) / karte.breitePx)) / VERGROESSERUNG_HOECHSTENS
    : OHNE_BILD_BREITE_MIN;
  if (breite < breiteMin) {
    breite = breiteMin;
    hoehe = breite / verhaeltnis;
  }
  const mitteX = (u.west + u.ost) / 2;
  const mitteY = (u.sued + u.nord) / 2;
  return { west: mitteX - breite / 2, ost: mitteX + breite / 2, sued: mitteY - hoehe / 2, nord: mitteY + hoehe / 2 };
}

/** Mercator-Meter auf die Karte im SVG (0 bis 350, 0 bis 260). */
export function aufKarte({ x, y }, ausschnitt) {
  return {
    x: ((x - ausschnitt.west) / (ausschnitt.ost - ausschnitt.west)) * KARTE_BREITE,
    y: ((ausschnitt.nord - y) / (ausschnitt.nord - ausschnitt.sued)) * KARTE_HOEHE,
  };
}

/** Wo ein Ort im Kartenbild liegt, in Bildpunkten von oben links: { x, y }. */
export function bildpunkt(karte, breite, laenge) {
  const { x, y } = mercator(breite, laenge);
  const g = karte.gebiet;
  return {
    x: ((x - g.west) / (g.ost - g.west)) * karte.breitePx,
    y: ((g.nord - y) / (g.nord - g.sued)) * karte.hoehePx,
  };
}

/** Abstand zweier Orte auf der Erde in Metern (Haversine). */
export function abstandMeter(a, b) {
  const dB = grad(b.breite - a.breite);
  const dL = grad(b.laenge - a.laenge);
  const h = Math.sin(dB / 2) ** 2 + Math.cos(grad(a.breite)) * Math.cos(grad(b.breite)) * Math.sin(dL / 2) ** 2;
  return 2 * R_ERDE * Math.asin(Math.min(1, Math.sqrt(h)));
}

const runden = (zahl) => Math.round(zahl * 10) / 10;

/**
 * Alles für die Karte einer Strecke: Ausschnitt, Linie, Start, Bild (oder null) und die Zeile
 * darunter. «karten» sind geprüft und sortiert; null, solange sie nicht geladen sind.
 * @returns {{ punkte: {x:number,y:number}[], start: {x:number,y:number}, startText: string,
 *   startUndZiel: boolean, bild: { pfad, x, y, breite, hoehe, quelle } | null }}
 */
export function karteBestimmen(punkte, karten = null) {
  const karte = Array.isArray(karten) ? karteWaehlen(punkte, karten) : null;
  const ausschnitt = ausschnittBestimmen(punkte, karte);
  const linie = punkte.map((p) => {
    const { x, y } = aufKarte(mercator(p.breite, p.laenge), ausschnitt);
    return { x: runden(x), y: runden(y) };
  });
  const startUndZiel = abstandMeter(punkte[0], punkte.at(-1)) < START_ZIEL_METER;
  let bild = null;
  if (karte) {
    const g = karte.gebiet;
    const obenLinks = aufKarte({ x: g.west, y: g.nord }, ausschnitt);
    const untenRechts = aufKarte({ x: g.ost, y: g.sued }, ausschnitt);
    bild = {
      pfad: karte.bild,
      x: runden(obenLinks.x),
      y: runden(obenLinks.y),
      breite: runden(untenRechts.x - obenLinks.x),
      hoehe: runden(untenRechts.y - obenLinks.y),
      quelle: karte.quelle,
    };
  }
  return { punkte: linie, start: linie[0], startUndZiel, startText: startUndZiel ? 'Start und Ziel' : 'Start', bild };
}
