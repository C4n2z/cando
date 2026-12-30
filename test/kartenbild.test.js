// Tests der Karte (Spec 007, Teil 7-5). Alle Orte, Gebiete und Strecken sind erfunden und liegen
// mitten im Atlantik, wo es kein Land gibt.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  KARTE_ANZEIGE_HOECHSTENS, KARTE_BREITE, KARTE_HOEHE, abstandMeter, aufKarte, ausschnittBestimmen, bildpunkt,
  karteBestimmen, kartePruefen, kartenPruefen, karteWaehlen, mercator, streckePruefen,
} from '../src/kartenbild.js';
import { ERFUNDENE_KARTE } from '../src/testdaten.js';

const R = 6378137;
/** Umkehrung von Web Mercator, nur für die Tests. */
const ort = (x, y) => ({ laenge: (x / R) * (180 / Math.PI), breite: (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI) });

/** Erfundenes Gebiet: 1000 × 800 Bildpunkte, 5 m pro Bildpunkt, um 30° N, 40° W. */
const GEBIET = { west: -4460000, ost: -4455000, sued: 3500000, nord: 3504000 };
const karte = (mehr = {}) => ({
  schema: 1, bild: 'kartenbilder/erfunden-gebiet.png', breitePx: 1000, hoehePx: 800, quelle: '© Erfunden', gebiet: GEBIET, ...mehr,
});
const geprueft = (mehr, kennung = 'erfunden-gebiet') => kartePruefen(karte(mehr), kennung);

test('mercator: bekannte Werte von EPSG:3857', () => {
  assert.equal(mercator(0, 0).x, 0);
  assert.ok(Math.abs(mercator(0, 0).y) < 1e-6);
  assert.ok(Math.abs(mercator(0, 180).x - 20037508.34) < 0.01);
  assert.ok(Math.abs(mercator(85.0511287798, 0).y - 20037508.34) < 0.1);
  assert.ok(Math.abs(mercator(-30, -40).y + mercator(30, -40).y) < 1e-6, 'symmetrisch zum Äquator');
});

test('Kriterium 5: Ecken und Mitte eines erfundenen Gebiets landen auf 1 Bildpunkt genau', () => {
  const k = geprueft();
  const faelle = [
    [GEBIET.west, GEBIET.nord, 0, 0],
    [GEBIET.ost, GEBIET.nord, 1000, 0],
    [GEBIET.west, GEBIET.sued, 0, 800],
    [GEBIET.ost, GEBIET.sued, 1000, 800],
    [(GEBIET.west + GEBIET.ost) / 2, (GEBIET.sued + GEBIET.nord) / 2, 500, 400],
  ];
  for (const [x, y, px, py] of faelle) {
    const o = ort(x, y);
    const p = bildpunkt(k, o.breite, o.laenge);
    assert.ok(Math.abs(p.x - px) <= 1 && Math.abs(p.y - py) <= 1, `${px},${py}: ${p.x},${p.y}`);
  }
});

test('streckePruefen: ungültige Punkte fallen weg, unter 2 Punkten, ungleich lang oder über 1500 keine Karte', () => {
  assert.deepEqual(streckePruefen({ breite: [30, 'x', 30.1, 90], laenge: [-40, -40, -40.1, -40] }),
    [{ breite: 30, laenge: -40 }, { breite: 30.1, laenge: -40.1 }]);
  assert.equal(streckePruefen({ breite: [30, 30.1], laenge: [-40] }), null);
  assert.equal(streckePruefen({ breite: [30, 30.1], laenge: [-40, 181] }), null);
  assert.equal(streckePruefen({ breite: Array(1501).fill(30), laenge: Array(1501).fill(-40) }), null);
  assert.equal(streckePruefen({ breite: Array(1500).fill(30), laenge: Array(1500).fill(-40) }).length, 1500);
  assert.equal(streckePruefen(null), null);
});

test('kartePruefen: nur relative Bilder unter kartenbilder/, gültige Grössen, Gebiet und Quelle', () => {
  assert.notEqual(geprueft(), null);
  assert.notEqual(geprueft({ bild: 'kartenbilder/erfunden-1.jpg' }), null);
  for (const bild of [
    'https://example.org/karte.png', 'kartenbilder/../geheim.png', '/kartenbilder/erfunden.png', 'kartenbilder/Erfunden.png',
    'kartenbilder/erfunden.svg', 'kartenbilder/erfunden.png?x', 'bilder/erfunden.png', 'kartenbilder/sub/erfunden.png',
  ]) {
    assert.equal(geprueft({ bild }), null, bild);
  }
  for (const mehr of [
    { breitePx: 99 }, { hoehePx: 8001 }, { breitePx: 500.5 }, { quelle: '' }, { quelle: undefined }, { schema: 2 },
    { gebiet: { ...GEBIET, west: GEBIET.ost } }, { gebiet: { ...GEBIET, sued: GEBIET.nord + 1 } }, { gebiet: { ...GEBIET, nord: 'x' } },
  ]) {
    assert.equal(geprueft(mehr), null, JSON.stringify(mehr));
  }
  // kartenPruefen: nur «karten/…», nach Kennung sortiert, ungültige fallen weg
  const liste = kartenPruefen([
    { schluessel: 'karten/erfunden-b', daten: karte() },
    { schluessel: 'karten/erfunden-a', daten: karte() },
    { schluessel: 'auswertung/erfunden-c', daten: karte() },
    { schluessel: 'karten/erfunden-d', daten: karte({ bild: 'https://example.org/x.png' }) },
  ]);
  assert.deepEqual(liste.map((k) => k.kennung), ['erfunden-a', 'erfunden-b']);
});

/** Erfundene Strecke in Mercator-Metern, als Orte. */
const strecke = (...meter) => meter.map(([x, y]) => ort(x, y));
const MITTE = strecke([-4458000, 3502000], [-4457000, 3502500], [-4457500, 3501500]);

test('karteWaehlen: kleinstes Gebiet mit der ganzen Strecke, bei gleich grossen das erste nach Kennung', () => {
  const gross = kartePruefen(karte({ gebiet: { west: -4470000, ost: -4450000, sued: 3490000, nord: 3510000 } }), 'erfunden-gross');
  const klein = geprueft({}, 'erfunden-klein');
  const gleich = geprueft({}, 'erfunden-auch-klein');
  assert.equal(karteWaehlen(MITTE, [gross, klein]).kennung, 'erfunden-klein');
  assert.equal(karteWaehlen(MITTE, kartenPruefen([
    { schluessel: 'karten/erfunden-klein', daten: karte() }, { schluessel: 'karten/erfunden-auch-klein', daten: karte() },
  ])).kennung, gleich.kennung);
});

test('Kriterium 6: liegt nur ein Punkt ausserhalb aller Gebiete, erscheint die Linie ohne Bild', () => {
  const ausserhalb = [...MITTE, ort(-4461000, 3502000)];
  assert.equal(karteWaehlen(ausserhalb, [geprueft()]), null);
  const gezeichnet = karteBestimmen(ausserhalb, [geprueft()]);
  assert.equal(gezeichnet.bild, null);
  assert.equal(gezeichnet.punkte.length, 4, 'die Linie bleibt');
  // Solange die Kartenbilder nicht geladen sind: auch ohne Bild
  assert.equal(karteBestimmen(MITTE, null).bild, null);
});

test('ausschnittBestimmen: Verhältnis 350 zu 260, je Seite mindestens 10 % Rand, höchstens 2-fach vergrössert', () => {
  const k = geprueft();
  for (const punkte of [MITTE, strecke([-4459900, 3500100], [-4455100, 3503900]), strecke([-4458000, 3502000], [-4457990, 3502010])]) {
    const a = ausschnittBestimmen(punkte, k);
    const breite = a.ost - a.west;
    const hoehe = a.nord - a.sued;
    assert.ok(Math.abs(breite / hoehe - KARTE_BREITE / KARTE_HOEHE) < 1e-9);
    for (const p of punkte.map((o) => aufKarte(mercator(o.breite, o.laenge), a))) {
      assert.ok(p.x >= KARTE_BREITE * 0.1 - 1e-6 && p.x <= KARTE_BREITE * 0.9 + 1e-6, `x ${p.x}`);
      assert.ok(p.y >= KARTE_HOEHE * 0.1 - 1e-6 && p.y <= KARTE_HOEHE * 0.9 + 1e-6, `y ${p.y}`);
    }
    // CSS-Pixel pro Bildpunkt bei der grössten Breite der Karte
    const meterProBildpunkt = (GEBIET.ost - GEBIET.west) / 1000;
    assert.ok((KARTE_ANZEIGE_HOECHSTENS / breite) * meterProBildpunkt <= 2 + 1e-9);
  }
  // Ohne Bild: mindestens 400 m breit, auch bei einem sehr kurzen Weg
  const kurz = ausschnittBestimmen(strecke([-4458000, 3502000], [-4457999, 3502000]), null);
  assert.ok(kurz.ost - kurz.west >= 400);
});

test('karteBestimmen: Bild an der richtigen Stelle, «Start und Ziel» unter 200 m, sonst «Start»', () => {
  const k = geprueft();
  const runde = [...MITTE, ort(-4458050, 3502000)];
  const gezeichnet = karteBestimmen(runde, [k]);
  assert.equal(gezeichnet.startText, 'Start und Ziel');
  assert.equal(gezeichnet.bild.pfad, 'kartenbilder/erfunden-gebiet.png');
  assert.equal(gezeichnet.bild.quelle, '© Erfunden');
  // Die Ecke oben links des Gebiets liegt im Ausschnitt dort, wo das Bild beginnt
  const a = ausschnittBestimmen(runde, k);
  const ecke = aufKarte({ x: GEBIET.west, y: GEBIET.nord }, a);
  assert.ok(Math.abs(gezeichnet.bild.x - ecke.x) <= 0.1 && Math.abs(gezeichnet.bild.y - ecke.y) <= 0.1);
  assert.equal(karteBestimmen(MITTE, [k]).startText, 'Start');
  // Abstand auf der Erde, nicht in Mercator-Metern: 0,001° Breite sind etwa 111 m
  assert.ok(Math.abs(abstandMeter({ breite: 30, laenge: -40 }, { breite: 30.001, laenge: -40 }) - 111.2) < 0.5);
});

test('Erfundenes Kartenbild der Testdaten: gültig und mitten im Atlantik', () => {
  const k = kartePruefen(ERFUNDENE_KARTE, 'erfunden-atlantik');
  assert.notEqual(k, null);
  const nw = ort(k.gebiet.west, k.gebiet.nord);
  const so = ort(k.gebiet.ost, k.gebiet.sued);
  for (const o of [nw, so]) {
    assert.ok(o.breite > 29 && o.breite < 31 && o.laenge > -41 && o.laenge < -39, JSON.stringify(o));
  }
});
