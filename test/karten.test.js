// Tests der Regeln für «Meine Karten». Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datumMitMonat, istDatum, tageVerschieben } from '../src/datum.js';
import {
  KARTEN, KEINE_EINORDNUNG, WOCHE_OHNE_PLAN, anteilPruefen, karteBestimmen, kartenBestimmen, standText,
  standardAuswahl, zahlText,
} from '../src/karten.js';
import { testdatenErstellen } from '../src/testdaten.js';

const HEUTE = '2026-12-31';
const karte = (kennung, daten) => karteBestimmen(kennung, daten, HEUTE);

test('Datum: istDatum, tageVerschieben und datumMitMonat', () => {
  assert.equal(istDatum('2026-12-31'), true);
  for (const falsch of ['2026-02-30', '31.12.2026', '', null, undefined, 20261231]) assert.equal(istDatum(falsch), false);
  assert.equal(tageVerschieben('2027-01-01', -1), '2026-12-31');
  assert.equal(tageVerschieben('2028-02-28', 1), '2028-02-29');
  assert.equal(datumMitMonat('2026-12-14'), '14. Dezember');
  assert.equal(datumMitMonat('2025-03-01', true), '1. März 2025');
});

test('Spec §4: sieben Karten in fester Reihenfolge, die ersten vier sichtbar', () => {
  assert.deepEqual(KARTEN.map((k) => k.name), [
    'Rennzeit (geschätzt)', 'Schlaf', 'Essen', 'Letzte Woche', 'Lauftempo im Rennen', 'Laufen nach Stationen', 'Lunges',
  ]);
  assert.deepEqual(standardAuswahl().map((e) => e.sichtbar), [true, true, true, true, false, false, false]);
  assert.deepEqual(standardAuswahl().map((e) => e.kennung), KARTEN.map((k) => k.kennung));
});

test('standardAuswahl: jedes Mal eine neue Liste', () => {
  const erste = standardAuswahl();
  erste[0].sichtbar = false;
  assert.equal(standardAuswahl()[0].sichtbar, true);
});

test('Leitsatz 16: jede Karte sagt bei fehlenden Daten, was fehlt und was man tun kann', () => {
  for (const k of KARTEN) {
    assert.match(k.fehlt, /fehl/, k.kennung);
    assert.ok(k.fehlt.split('. ').length >= 2, `${k.kennung}: zwei Sätze, was fehlt und was man tut`);
    assert.ok(k.balkenBedeutung.length > 0, k.kennung);
  }
});

test('Leitsatz 17: nur die Rennzeit ist geschätzt und heisst so', () => {
  assert.deepEqual(KARTEN.filter((k) => k.herkunft === 'geschätzt').map((k) => k.kennung), ['rennzeit']);
  assert.match(KARTEN[0].name, /geschätzt/);
  for (const k of KARTEN) assert.ok(['gemessen', 'geschätzt'].includes(k.herkunft), k.kennung);
});

test('zahlText: Tausender mit «\'», Dezimalkomma', () => {
  assert.equal(zahlText(1840), "1'840");
  assert.equal(zahlText(12345678), "12'345'678");
  assert.equal(zahlText(999), '999');
  assert.equal(zahlText(8.3, 1), '8,3');
  assert.equal(zahlText(2, 1), '2,0');
});

test('Leitsatz 11: jedes Format mit Einheit', () => {
  assert.equal(karte('rennzeit', { vonMin: 72, bisMin: 75 }).wertText, '1:12–1:15 h');
  assert.equal(karte('rennzeit', { vonMin: 65, bisMin: 65 }).wertText, '1:05 h');
  assert.equal(karte('schlaf', { minuten: 440 }).wertText, '7 h 20 min');
  assert.equal(karte('schlaf', { minuten: 45 }).wertText, '0 h 45 min');
  assert.equal(karte('essen', { kcal: 1840, zielKcal: 2900 }).wertText, "1'840 von 2'900 kcal");
  assert.equal(karte('letzte-woche', { stunden: 8.3, geplantStunden: 8.5 }).wertText, '8,3 von 8,5 h');
  assert.equal(karte('lauftempo', { sekundenProKm: 312 }).wertText, '5:12 min/km');
  assert.equal(karte('laufen-stationen', { sekundenProKm: 305 }).wertText, '5:05 min/km');
  assert.equal(karte('lunges', { sekunden: 290 }).wertText, '4:50 min');
});

test('Kriterium 6: fehlender Wert zeigt «Noch keine Daten», nie 0 und nie einen Balken', () => {
  const falsche = {
    rennzeit: [{}, { vonMin: 0, bisMin: 75 }, { vonMin: 0.2, bisMin: 0.4 }, { vonMin: 'schnell', bisMin: 75 }, { vonMin: 76, bisMin: 75 }],
    schlaf: [{}, { minuten: 0 }, { minuten: 0.3 }, { minuten: -10 }, { minuten: Number.NaN }, { minuten: '440' }],
    essen: [{ kcal: 1840 }, { kcal: 1840, zielKcal: 0 }, { kcal: 1840, zielKcal: 0.4 }, { kcal: -1, zielKcal: 2900 }, { kcal: 'viel', zielKcal: 2900 }],
    'letzte-woche': [{}, { stunden: -1, geplantStunden: 8 }, { stunden: 8 }, { stunden: 8, geplantStunden: -2 }],
    lauftempo: [{}, { sekundenProKm: 0 }, { sekundenProKm: 0.3 }, { sekundenProKm: Infinity }],
    'laufen-stationen': [{}, { sekundenProKm: -300 }],
    lunges: [{}, { sekunden: 0 }, { sekunden: 0.4 }],
  };
  for (const [kennung, liste] of Object.entries(falsche)) {
    for (const daten of [null, undefined, 'Text', ...liste]) {
      const k = karte(kennung, { ...daten, anteil: 50, satz: 'Erfundener Satz', datum: HEUTE });
      const ohneDaten = karte(kennung, daten);
      for (const ergebnis of [k, ohneDaten]) {
        assert.equal(ergebnis.wertText, null, `${kennung} ${JSON.stringify(daten)}`);
        assert.equal(ergebnis.balken, null);
        assert.equal(ergebnis.stand, null);
        assert.equal(ergebnis.satz, KARTEN.find((x) => x.kennung === kennung).fehlt);
      }
    }
  }
});

test('0 kcal gegessen und 0 h trainiert sind echte Werte, mit leerem Balken', () => {
  const essen = karte('essen', { kcal: 0, zielKcal: 2900, datum: HEUTE });
  assert.equal(essen.wertText, '0 von 2\'900 kcal');
  assert.equal(essen.balken, 0);
  const woche = karte('letzte-woche', { stunden: 0, geplantStunden: 8 });
  assert.equal(woche.wertText, '0,0 von 8,0 h');
  assert.equal(woche.balken, 0);
});

test('Woche ohne Plan: echte Stunden, kein Balken, keine Aufforderung zum Training', () => {
  const ohnePlan = karte('letzte-woche', { stunden: 2, geplantStunden: 0, satz: 'Erfundener Satz' });
  assert.equal(ohnePlan.wertText, '2,0 h');
  assert.equal(ohnePlan.balken, null);
  assert.equal(ohnePlan.satz, WOCHE_OHNE_PLAN);
  // Ein Plan, der gerundet 0,0 h ist, gilt als «nichts geplant», nie «0,0 von 0,0 h» mit vollem Balken.
  const winzig = karte('letzte-woche', { stunden: 0.04, geplantStunden: 0.04 });
  assert.deepEqual([winzig.wertText, winzig.balken, winzig.satz], ['0,0 h', null, WOCHE_OHNE_PLAN]);
  assert.equal(karte('letzte-woche', { stunden: 1, geplantStunden: 0.05 }).wertText, '1,0 von 0,1 h');
  // Fehlen die Werte wirklich, ist es «Noch keine Daten» mit dem Satz aus dem Katalog.
  assert.equal(karte('letzte-woche', { geplantStunden: 0 }).wertText, null);
});

test('Balken bei Essen und Letzte Woche kommt aus dem Wert, höchstens 100', () => {
  assert.equal(karte('essen', { kcal: 1840, zielKcal: 2900, anteil: 10 }).balken, 63);
  assert.equal(karte('essen', { kcal: 3100, zielKcal: 2900 }).balken, 100);
  assert.equal(karte('letzte-woche', { stunden: 8.3, geplantStunden: 8.5 }).balken, 98);
  assert.equal(karte('letzte-woche', { stunden: 10, geplantStunden: 8 }).balken, 100);
});

test('Balken aus den Daten: ausserhalb 0–100 oder keine Zahl heisst kein Balken, nie begrenzt', () => {
  assert.equal(anteilPruefen(85), 85);
  assert.equal(anteilPruefen(0), 0);
  assert.equal(anteilPruefen(100), 100);
  assert.equal(anteilPruefen(84.6), 85);
  for (const falsch of [-5, 140, Number.NaN, '85', null, undefined]) assert.equal(anteilPruefen(falsch), null);
  assert.equal(karte('schlaf', { minuten: 440, anteil: 140 }).balken, null);
  assert.equal(karte('schlaf', { minuten: 440 }).balken, null);
  assert.equal(karte('schlaf', { minuten: 440, anteil: 92 }).balken, 92);
  assert.equal(karte('schlaf', { minuten: 440, anteil: 92 }).wertText, '7 h 20 min');
});

test('Leitsatz 11: Stand heute, gestern, Datum, anderes Jahr, sonst «unbekannt»', () => {
  assert.equal(standText(HEUTE, HEUTE), 'Stand: heute');
  assert.equal(standText('2026-12-30', HEUTE), 'Stand: gestern');
  assert.equal(standText('2026-12-31', '2027-01-01'), 'Stand: gestern');
  assert.equal(standText('2026-12-14', HEUTE), 'Stand: 14. Dezember');
  assert.equal(standText('2026-12-14', '2027-01-02'), 'Stand: 14. Dezember 2026');
  for (const falsch of [undefined, null, '', '2026-13-01', 'gestern', '2027-01-01']) {
    assert.equal(standText(falsch, HEUTE), 'Stand: unbekannt', String(falsch));
  }
});

test('Stand: nur bei Karten mit Messwert, «Letzte Woche» hat keinen', () => {
  assert.equal(karte('schlaf', { minuten: 440 }).stand, 'Stand: unbekannt');
  assert.equal(karte('schlaf', { minuten: 440, datum: '2026-12-30' }).stand, 'Stand: gestern');
  assert.equal(karte('letzte-woche', { stunden: 8, geplantStunden: 8, datum: HEUTE }).stand, null);
});

test('Einordnung: fehlt der Satz, steht ein fester Satz, nie ein leerer', () => {
  assert.equal(karte('schlaf', { minuten: 440 }).satz, KEINE_EINORDNUNG);
  assert.equal(karte('schlaf', { minuten: 440, satz: '   ' }).satz, KEINE_EINORDNUNG);
  assert.equal(karte('schlaf', { minuten: 440, satz: 42 }).satz, KEINE_EINORDNUNG);
  assert.equal(karte('schlaf', { minuten: 440, satz: ' Erfundener Satz ' }).satz, 'Erfundener Satz');
});

test('karteBestimmen: unbekannte Kennung gibt null', () => {
  assert.equal(karte('puls', { wert: 1 }), null);
});

test('kartenBestimmen: nur sichtbare Karten, in Reihenfolge der Auswahl', () => {
  const daten = testdatenErstellen(HEUTE).karten;
  const auswahl = [
    { kennung: 'lunges', sichtbar: true },
    { kennung: 'schlaf', sichtbar: false },
    { kennung: 'unbekannt', sichtbar: true },
    { kennung: 'essen', sichtbar: true },
    { kennung: 'lunges', sichtbar: true },
    null,
    { kennung: 'rennzeit', sichtbar: 'ja' },
  ];
  assert.deepEqual(kartenBestimmen(auswahl, daten, HEUTE).map((k) => k.kennung), ['lunges', 'essen']);
  assert.deepEqual(kartenBestimmen(null, daten, HEUTE), []);
});

test('kartenBestimmen: ohne Kartendaten überall «Noch keine Daten»', () => {
  for (const ohne of [null, undefined, {}]) {
    const karten = kartenBestimmen(standardAuswahl(), ohne, HEUTE);
    assert.equal(karten.length, 4);
    assert.ok(karten.every((k) => k.wertText === null && k.balken === null));
  }
});

test('Testdaten: alle Karten haben gültige Werte, Stand und Einordnung', () => {
  const daten = testdatenErstellen(HEUTE).karten;
  const alle = KARTEN.map((k) => ({ kennung: k.kennung, sichtbar: true }));
  for (const k of kartenBestimmen(alle, daten, HEUTE)) {
    assert.notEqual(k.wertText, null, k.kennung);
    assert.notEqual(k.balken, null, k.kennung);
    assert.notEqual(k.satz, KEINE_EINORDNUNG, k.kennung);
    assert.notEqual(k.stand, 'Stand: unbekannt', k.kennung);
  }
});

test('Testdaten: Fall «ohne-kartenwerte» lässt Schlaf und Essen fehlen', () => {
  const karten = kartenBestimmen(standardAuswahl(), testdatenErstellen(HEUTE, 'ohne-kartenwerte').karten, HEUTE);
  assert.deepEqual(karten.map((k) => k.wertText === null), [false, true, true, false]);
});
