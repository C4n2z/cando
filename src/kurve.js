// Kurven für Puls und Pace (Spec 007, Abschnitt 2, Teil 7-4). Reine Funktionen ohne Oberfläche.
//
// Ablauf: Werte prüfen (ungültige zählen als null), kurze Spitzen (höchstens 10 s) wie null behandeln,
// leicht glätten (Mittel der gültigen Werte im Fenster von 5, null bleibt null), danach die
// Skala bestimmen (Zielbereich und mindestens 90 % der Werte) und die Punkte berechnen.
// Die App rechnet keine Messwerte aus: Durchschnitt, Höchstwert und schnellster km kommen aus
// den Daten. Die Kurve ist nur fürs Auge.

/** Grösse jeder Kurve im SVG (viewBox), wie in der Vorlage der Spec. */
export const KURVE_BREITE = 350;
export const KURVE_HOEHE = 70;
/** Höchstens so viele Werte pro Kurve (Spec 007, Aufbau der Daten). */
export const KURVE_WERTE_HOECHSTENS = 1500;

/** Glätten: Fenster von 5, also 2 Werte auf jeder Seite. */
const HALB = 2;
/** Eine Spitze dauert höchstens so viele Sekunden. Länger ist ein echter Abschnitt. */
const SPITZE_SEK = 10;
/** Luft über und unter den Werten, als Anteil der Spanne. */
const LUFT = 0.08;
/** Strichbreite der Linie: So weit bleibt die Linie vom oberen und unteren Rand weg. */
const RAND = 2;

/**
 * Puls und Pace: gültige Bereiche, Abweichung für eine Spitze und kleinste Spanne der Skala.
 * Begründung der festen Werte: Der Puls steigt oder fällt in 10 s kaum um mehr als 25 bpm und
 * gleich wieder zurück, ein Messfehler (Gurt, Uhr am Handgelenk) schon. 90 s/km sind bei 6:00 /km
 * ein Viertel: So springt die Pace für wenige Sekunden nur bei einem GPS-Fehler. Die Skala ist
 * mindestens 10 bpm bzw. 30 s/km hoch, damit eine gleichmässige Kurve nicht wie ein Gezitter aussieht.
 */
export const PULS_KURVE = { von: 30, bis: 230, ausreisser: 25, spanneMin: 10 };
export const PACE_KURVE = { von: 120, bis: 1200, ausreisser: 90, spanneMin: 30 };

const gueltig = (x) => typeof x === 'number' && Number.isFinite(x);
const istZahlPositiv = (x) => gueltig(x) && x > 0;

/**
 * Werte einer Kurve aus den Daten. Keine Liste oder mehr als 1500 Einträge: null.
 * Ungültige Einzelwerte (keine Zahl, ausserhalb des Bereichs) zählen als null.
 * Unter 2 gültigen Werten: null (dann fehlt der ganze Teil).
 */
export function verlaufWerte(liste, { von, bis }) {
  if (!Array.isArray(liste) || liste.length > KURVE_WERTE_HOECHSTENS) return null;
  const werte = Array.from(liste, (x) => (gueltig(x) && x >= von && x <= bis ? x : null));
  return werte.filter((x) => x !== null).length >= 2 ? werte : null;
}

/** Gültige Werte im Fenster von 5 um Stelle i (am Anfang und Ende kürzer). */
function fenster(werte, i) {
  return werte.slice(Math.max(0, i - HALB), i + HALB + 1).filter((x) => x !== null);
}

/**
 * Kurze Spitzen wie null behandeln (eigene Auslegung, damit kein Zacken entsteht).
 * Eine Spitze sind aufeinanderfolgende gültige Werte, zusammen höchstens 10 s lang, die alle in
 * dieselbe Richtung um mehr als «abweichung» vom gültigen Wert davor und danach abweichen. Davor und
 * danach müssen untereinander nah sein (höchstens «abweichung»). Am Anfang zählen nur die zwei Werte
 * danach, am Ende die zwei davor, und diese zwei müssen nah beieinander sein: So fällt ein falscher
 * Wert beim Start weg, aber nie ein richtiger Wert, nur weil gleich danach ein falscher kommt.
 * Was länger als 10 s dauert, bleibt, auch kurze Intervalle und Steigerungen. Bei «abstandSek»
 * über 10 s fällt in der Mitte nichts weg, nur ein einzelner erster oder letzter Wert: Ein echter
 * Abschnitt, der genau im ersten oder letzten Messpunkt allein liegt, kommt praktisch nicht vor,
 * ein falscher Wert beim Start schon. null (Stehzeit) bleibt null und unterbricht keine Spitze.
 */
export function ausreisserEntfernen(werte, abweichung, abstandSek) {
  if (!istZahlPositiv(abstandSek)) return [...werte];
  const laengeMax = Math.floor(SPITZE_SEK / abstandSek);
  const stellen = werte.flatMap((x, i) => (x === null ? [] : [i]));
  const ergebnis = [...werte];
  const weit = (a, b) => Math.abs(a - b) > abweichung;
  // Die letzten zwei bereinigten gültigen Werte vor «start», laufend mitgeführt (schnell auch bei 1500 Werten).
  // Davor zählt der bereinigte Wert: Eine schon entfernte Spitze ist kein Bezug.
  let vorher = [];
  for (let start = 0; start < stellen.length; start += 1) {
    if (start > 0 && ergebnis[stellen[start - 1]] !== null) vorher = [...vorher, werte[stellen[start - 1]]].slice(-2);
    const amRand = start === 0 || start === stellen.length - 1;
    const hierMax = amRand ? Math.max(1, laengeMax) : laengeMax;
    for (let laenge = 1; laenge <= hierMax && start + laenge <= stellen.length; laenge += 1) {
      const lauf = stellen.slice(start, start + laenge).map((i) => werte[i]);
      const nachher = stellen.slice(start + laenge, start + laenge + 2).map((i) => werte[i]);
      const davor = vorher.at(-1) ?? null;
      const danach = nachher[0] ?? null;
      if (davor === null && danach === null) break;
      if (davor !== null && danach !== null && weit(davor, danach)) continue;
      // Am Rand: zwei übereinstimmende Werte auf der anderen Seite als Bezug
      const rand = davor === null ? nachher : danach === null ? vorher : null;
      if (rand !== null && (rand.length < 2 || weit(rand[0], rand[1]))) continue;
      const bezug = [davor, danach].filter((x) => x !== null);
      const hoeher = lauf.every((x) => bezug.every((b) => x - b > abweichung));
      const tiefer = lauf.every((x) => bezug.every((b) => b - x > abweichung));
      if (hoeher || tiefer) {
        for (let k = start; k < start + laenge; k += 1) ergebnis[stellen[k]] = null;
        break;
      }
    }
  }
  return ergebnis;
}

/** Leicht glätten: Mittel der gültigen Werte im Fenster von 5. null bleibt null. */
export function kurveGlaetten(werte) {
  return werte.map((x, i) => {
    if (x === null) return null;
    const nachbarn = fenster(werte, i);
    return nachbarn.reduce((summe, wert) => summe + wert, 0) / nachbarn.length;
  });
}

/**
 * Skala nach dem Glätten: das engste Fenster, das mindestens 90 % der gültigen Werte enthält,
 * erweitert bis zum kleinsten und grössten Wert, wenn diese nah sind (höchstens die halbe Spanne
 * entfernt), zusammen mit dem Zielbereich, dazu etwas Luft. Mindestens «spanneMin» hoch.
 * Werte ausserhalb laufen später am Rand entlang.
 * @param {(number|null)[]} werte geglättet
 * @param {{ von: number, bis: number } | null} ziel
 * @returns {{ von: number, bis: number }}
 */
export function skalaBestimmen(werte, ziel, { spanneMin }) {
  const sortiert = werte.filter((x) => x !== null).sort((a, b) => a - b);
  const anzahl = Math.ceil(sortiert.length * 0.9);
  let von = sortiert[0];
  let bis = sortiert.at(-1);
  for (let i = 0; i + anzahl - 1 < sortiert.length; i += 1) {
    if (sortiert[i + anzahl - 1] - sortiert[i] < bis - von) {
      von = sortiert[i];
      bis = sortiert[i + anzahl - 1];
    }
  }
  // Liegt der äusserste Wert nicht weiter als die halbe Spanne über dem Fenster, kommt er mit hinein:
  // So kleben Spitzen (zum Beispiel die Sätze einer Krafteinheit) nicht flach am Rand. Nur was weiter
  // weg liegt, ist ein Ausreisser und läuft am Rand entlang.
  const spanne = Math.max(bis - von, spanneMin);
  if (sortiert[0] >= von - spanne / 2) von = sortiert[0];
  if (sortiert.at(-1) <= bis + spanne / 2) bis = sortiert.at(-1);
  if (ziel) {
    von = Math.min(von, ziel.von);
    bis = Math.max(bis, ziel.bis);
  }
  const luft = (bis - von) * LUFT;
  von -= luft;
  bis += luft;
  if (bis - von < spanneMin) {
    const mitte = (von + bis) / 2;
    von = mitte - spanneMin / 2;
    bis = mitte + spanneMin / 2;
  }
  return { von, bis };
}

/** Höhe im SVG für einen Wert. «schnellOben»: kleine Werte oben (Pace). Auf den Rand begrenzt. */
function hoeheVon(wert, skala, schnellOben) {
  const anteil = Math.min(1, Math.max(0, (wert - skala.von) / (skala.bis - skala.von)));
  const nutzbar = KURVE_HOEHE - 2 * RAND;
  return schnellOben ? RAND + anteil * nutzbar : RAND + (1 - anteil) * nutzbar;
}

const runden = (zahl) => Math.round(zahl * 10) / 10;

/**
 * Punkte der Linie: x nach Stelle über die ganze Breite, y aus der Skala. null gibt keinen Punkt,
 * die Linie geht über die Lücke hinweg. «schnellOben» für Pace: schneller (weniger s/km) ist höher.
 * @returns {{ x: number, y: number }[]}
 */
export function kurvePunkte(werte, skala, { schnellOben = false } = {}) {
  const schritt = KURVE_BREITE / Math.max(1, werte.length - 1);
  const punkte = [];
  werte.forEach((wert, i) => {
    if (wert !== null) punkte.push({ x: runden(i * schritt), y: runden(hoeheVon(wert, skala, schnellOben)) });
  });
  return punkte;
}

/** Grauer Zielbereich im SVG: { y, hoehe }, oder null ohne Ziel. */
export function zielBand(ziel, skala, { schnellOben = false } = {}) {
  if (!ziel) return null;
  const a = hoeheVon(ziel.von, skala, schnellOben);
  const b = hoeheVon(ziel.bis, skala, schnellOben);
  return { y: runden(Math.min(a, b)), hoehe: runden(Math.abs(a - b)) };
}

/**
 * Alles für eine Kurve: Werte prüfen, Ausreisser weg, glätten, Skala, Punkte, Zielband.
 * Gibt null zurück, wenn es keine 2 gültigen Werte gibt (dann fehlt der ganze Teil).
 * @param {unknown} liste Werte aus den Daten
 * @param {{ von: number, bis: number } | null} ziel geprüft
 * @param {typeof PULS_KURVE} art PULS_KURVE oder PACE_KURVE
 * @param {number} abstandSek Sekunden zwischen zwei Werten
 */
export function kurveBestimmen(liste, ziel, art, abstandSek, { schnellOben = false } = {}) {
  const roh = verlaufWerte(liste, art);
  if (roh === null) return null;
  const ohneAusreisser = ausreisserEntfernen(roh, art.ausreisser, abstandSek);
  if (ohneAusreisser.filter((x) => x !== null).length < 2) return null;
  const geglaettet = kurveGlaetten(ohneAusreisser);
  const skala = skalaBestimmen(geglaettet, ziel, art);
  return {
    punkte: kurvePunkte(geglaettet, skala, { schnellOben }),
    band: zielBand(ziel, skala, { schnellOben }),
  };
}

/** Punkte als Text für das Attribut «points» einer Polyline: «0,62 9,50 …». */
export const punkteText = (punkte) => punkte.map(({ x, y }) => `${x},${y}`).join(' ');
