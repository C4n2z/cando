// Tests der Kurven in der Auswertung (Spec 007, Teil 7-4): Prüfen, Anzeige und Satz für Vorlesegeräte.
// Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auswertungAnzeigeBestimmen, auswertungPruefen, kmPruefen, zielPruefen } from '../src/auswertung.js';
import { kurveElement } from '../src/auswertungsgrafik.js';
import { dokumentErstellen } from './hilfen/mini-dom.js';

const DATUM = '2026-12-28';
const SCHLUESSEL = `auswertung/${DATUM}_erfunden-lauf`;
const lesbar = (text) => text.replaceAll(' ', ' ').replaceAll('⁠', '');

// Erfundener Verlauf, dessen Mittel und Höchstwert klar von puls.schnitt und puls.max abweichen:
// Rechnet die App selbst, stünde 100 oder 120 statt 152 und 171 da (Regel 7).
const PULS = [100, 100, 100, 120, 120, 120, 100, 100];
const PACE = [500, 500, 520, 520, 500, 500];

const dokument = (mehr = {}) => ({
  schema: 1, datum: DATUM, einheitId: 'erfunden-lauf', titel: 'Erfundener Lauf', art: 'lauf', quelle: 'garmin',
  dauerSek: 2400, distanzM: 6000, paceSek: 374, puls: { schnitt: 152, max: 171 },
  ziel: { puls: { von: 130, bis: 152 }, pace: { vonSek: 360, bisSek: 391 } },
  km: { schnellsterSek: 367, langsamsterSek: 382 },
  verlauf: { abstandSek: 30, puls: PULS, pace: PACE },
  ...mehr,
});

function anzeige(mehr) {
  const geprueft = auswertungPruefen(dokument(mehr), SCHLUESSEL);
  assert.equal(geprueft.zustand, 'ok');
  return auswertungAnzeigeBestimmen({ auswertung: geprueft.auswertung });
}

test('Puls und Pace: Ziel, «Höchster Puls» und schnellster/langsamster km aus den Daten', () => {
  const { puls, pace } = anzeige();
  assert.equal(lesbar(puls.zielText), 'Ziel 130–152 bpm');
  assert.equal(lesbar(puls.unten), 'Höchster Puls 171 bpm');
  assert.equal(lesbar(pace.zielText), 'Ziel 6:00–6:31 /km');
  assert.equal(lesbar(pace.unten), 'Schnellster km 6:07 /km · langsamster km 6:22 /km', 'mit Einheit (Leitsatz 11)');
  assert.ok(puls.kurve.band && pace.kurve.band);
  assert.doesNotMatch(JSON.stringify(pace), /km\/h/, 'nie km/h');
});

test('Regel 7: der Satz für Vorlesegeräte nimmt Schnitt und Bestwert aus den Daten, nie aus der Kurve', () => {
  const { puls, pace } = anzeige();
  assert.equal(puls.vorlesen, 'Pulsverlauf. Im Schnitt 152 bpm. Höchster Puls 171 bpm. Ziel 130 bis 152 bpm.');
  assert.equal(pace.vorlesen,
    'Paceverlauf, oben ist schneller. Im Schnitt 6:14 pro km. Schnellster Kilometer 6:07 pro km. Ziel 6:00 bis 6:31 pro km.');
  for (const falsch of ['100', '120', '8:20', '8:40']) {
    assert.doesNotMatch(puls.vorlesen + pace.vorlesen, new RegExp(`\\b${falsch}\\b`));
  }
});

test('Fehlt ein Wert, fehlt nur sein Satzteil, nie 0 oder «–»', () => {
  const ohneMax = anzeige({ puls: { schnitt: 152 } }).puls;
  assert.equal(ohneMax.unten, null);
  assert.equal(ohneMax.vorlesen, 'Pulsverlauf. Im Schnitt 152 bpm. Ziel 130 bis 152 bpm.');
  const ohnePace = anzeige({ paceSek: undefined }).pace;
  assert.equal(ohnePace.vorlesen, 'Paceverlauf, oben ist schneller. Schnellster Kilometer 6:07 pro km. Ziel 6:00 bis 6:31 pro km.');
  const ohneSchnellsten = anzeige({ km: { langsamsterSek: 382 } }).pace;
  assert.equal(lesbar(ohneSchnellsten.unten), 'Langsamster km 6:22 /km');
  assert.equal(ohneSchnellsten.vorlesen, 'Paceverlauf, oben ist schneller. Im Schnitt 6:14 pro km. Ziel 6:00 bis 6:31 pro km.');
  const ohneZiel = anzeige({ ziel: undefined });
  assert.equal(ohneZiel.puls.zielText, null);
  assert.equal(ohneZiel.puls.kurve.band, null, 'ohne Ziel kein grauer Bereich');
  for (const teil of [ohneMax, ohnePace, ohneSchnellsten, ohneZiel.puls, ohneZiel.pace]) {
    assert.doesNotMatch(`${teil.vorlesen} ${teil.unten ?? ''} ${teil.zielText ?? ''}`, /(^|\s)(0|–)(\s|$)/);
  }
});

test('puls.max unter puls.schnitt stimmt nicht und fällt weg, auch im Satz', () => {
  const geprueft = auswertungPruefen(dokument({ puls: { schnitt: 152, max: 140 } }), SCHLUESSEL).auswertung;
  assert.equal(geprueft.pulsMax, null);
  assert.equal(geprueft.pulsSchnitt, 152);
  const { puls } = anzeige({ puls: { schnitt: 152, max: 140 } });
  assert.equal(puls.unten, null);
  assert.doesNotMatch(puls.vorlesen, /140|Höchster/);
});

test('Kriterium 2: jeder Teil der Kurven fehlt einzeln', () => {
  // Unter 2 gültigen Werten fehlt der ganze Teil, auch «Höchster Puls»
  assert.equal(anzeige({ verlauf: { abstandSek: 30, puls: [140, 'x', 20], pace: PACE } }).puls, null);
  assert.notEqual(anzeige({ verlauf: { abstandSek: 30, puls: [140, 'x', 20], pace: PACE } }).pace, null);
  // Ungültiger Abstand: keine Kurven
  for (const abstandSek of [0, 3601, '30', undefined]) {
    const a = anzeige({ verlauf: { abstandSek, puls: PULS, pace: PACE } });
    assert.equal(a.puls, null);
    assert.equal(a.pace, null);
  }
  // Mehr als 1500 Werte: keine Kurve
  assert.equal(anzeige({ verlauf: { abstandSek: 1, puls: Array(1501).fill(140) } }).puls, null);
  // Alles zur Pace nur bei «lauf»
  for (const art of ['kraft', 'kurs', 'geraet', 'anderes', undefined]) {
    const a = anzeige({ art });
    assert.equal(a.pace, null, String(art));
    assert.notEqual(a.puls, null);
  }
});

test('zielPruefen und kmPruefen: nur gültige Bereiche, von kleiner als bis, schnellster nicht langsamer', () => {
  assert.deepEqual(zielPruefen({ puls: { von: 130, bis: 152 }, pace: { vonSek: 360, bisSek: 391 } }),
    { puls: { von: 130, bis: 152 }, pace: { von: 360, bis: 391 } });
  assert.deepEqual(zielPruefen({ puls: { von: 152, bis: 130 }, pace: { vonSek: 100, bisSek: 391 } }), { puls: null, pace: null });
  assert.deepEqual(zielPruefen('Ziel'), { puls: null, pace: null });
  assert.deepEqual(kmPruefen({ schnellsterSek: 382, langsamsterSek: 367 }), { schnellsterSek: null, langsamsterSek: null });
  assert.deepEqual(kmPruefen({ schnellsterSek: 367, langsamsterSek: 1300 }), { schnellsterSek: 367, langsamsterSek: null });
});

test('kurveElement: SVG als Bild mit Satz, Kopf und Zeile als Text, nie HTML (Kriterien 8 und 10)', () => {
  const dok = dokumentErstellen([]);
  const { puls, pace } = anzeige({ titel: '<b>erfunden</b>' });
  const element = kurveElement(dok, puls);
  const svg = element.finden((e) => e.tagName === 'SVG')[0];
  assert.equal(svg.getAttribute('role'), 'img');
  assert.equal(svg.getAttribute('aria-label'), puls.vorlesen);
  assert.ok(svg.namespaceURI.endsWith('/2000/svg'));
  assert.equal(svg.finden((e) => e.tagName === 'RECT').length, 1, 'grauer Zielbereich');
  assert.match(svg.finden((e) => e.tagName === 'POLYLINE')[0].getAttribute('points'), /^[\d.]+,[\d.]+( [\d.]+,[\d.]+)+$/);
  assert.equal(lesbar(element.finden((e) => e.classList.contains('auswertung-titel'))[0].textContent), 'Puls');
  assert.equal(lesbar(element.finden((e) => e.classList.contains('auswertung-ziel'))[0].textContent), 'Ziel 130–152 bpm');
  assert.equal(lesbar(element.finden((e) => e.classList.contains('kurve-unten'))[0].textContent), 'Höchster Puls 171 bpm');
  assert.equal(kurveElement(dok, pace).classList.contains('kurve--pace'), true);
});
