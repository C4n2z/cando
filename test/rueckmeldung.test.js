// Tests der Regeln für die Rückmeldung (Spec 006, Abschnitte 1 und 4). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planPruefen } from '../src/plan.js';
import {
  KG_FEHLER, NOTIZ_HOECHSTENS, ergebnisPasst, kgLesen, rueckmeldungErstellen, rueckmeldungPruefen,
  rueckmeldungSchluessel,
} from '../src/rueckmeldung.js';

const HEUTE = '2026-12-29';
const JETZT = new Date('2026-12-29T18:30:00.000Z');

/** Eine erfundene Krafteinheit mit Spanne (6 bis 8) und ohne Spanne, geprüft wie in der App. */
function einheitErfinden(ueberschreiben = {}) {
  const { einheiten } = planPruefen({
    schema: 1,
    einheiten: [{
      id: 'erfunden-kraft',
      datum: HEUTE,
      art: 'kraft',
      titel: 'Erfundene Kraft',
      schritte: [
        { text: 'Erfundenes Drücken', uebung: 'erfunden-druecken', steigerung: 2.5, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg: 50 } },
        { text: 'Erfundenes Tragen', uebung: 'erfunden-tragen', gewicht: { kg: 24, anzahl: 2 } },
      ],
      ...ueberschreiben,
    }],
  }, HEUTE);
  return einheiten[0];
}

const erstellen = (eingaben, einheit = einheitErfinden(), ausweich = false) => rueckmeldungErstellen({
  einheit, ausweich, eingaben, jetzt: JETZT,
});

test('rueckmeldungSchluessel: Datum und gültige id, sonst null', () => {
  assert.equal(rueckmeldungSchluessel(HEUTE, 'erfunden-kraft'), 'rueckmeldung/2026-12-29_erfunden-kraft');
  assert.equal(rueckmeldungSchluessel('2026-02-30', 'erfunden'), null);
  assert.equal(rueckmeldungSchluessel(HEUTE, 'Erfunden'), null);
  assert.equal(rueckmeldungSchluessel(HEUTE, null), null);
});

test('kgLesen: Komma, Punkt und «kg» erlaubt, mehr als eine Stelle ungültig, nie gerundet', () => {
  const gut = {
    50: 50, '52,5': 52.5, '52.5': 52.5, ' 7,5 ': 7.5, '0,5': 0.5, 500: 500, '500,0': 500,
    '50 kg': 50, '50kg': 50, '50 KG': 50, '102,5': 102.5,
  };
  for (const [text, kg] of Object.entries(gut)) assert.equal(kgLesen(text), kg, text);
  for (const text of ['0,4', '0', '500,1', '50,25', 'abc', '', '  ', "1'000", '-5', ',5', '5,', 'kg', '1e2', '50 g']) {
    assert.equal(kgLesen(text), null, text);
  }
  assert.equal(kgLesen(52.5), 52.5, 'eine Zahl geht auch');
  assert.equal(kgLesen(52.25), null);
  assert.equal(kgLesen(null), null);
  assert.equal(KG_FEHLER, 'Gib 0,5 bis 500 kg ein.');
});

test('ergebnisPasst: oben/mitte/unten nur mit Spanne, geschafft/nicht nur ohne', () => {
  for (const e of ['oben', 'mitte', 'unten']) {
    assert.equal(ergebnisPasst(e, true), true);
    assert.equal(ergebnisPasst(e, false), false);
  }
  for (const e of ['geschafft', 'nicht']) {
    assert.equal(ergebnisPasst(e, false), true);
    assert.equal(ergebnisPasst(e, true), false);
  }
  assert.equal(ergebnisPasst(undefined, true), false);
  assert.equal(ergebnisPasst('alle', false), false);
});

test('rueckmeldungErstellen: das ganze Dokument, mit der übergebenen Uhr', () => {
  const ergebnis = erstellen({
    anstrengung: 7,
    schmerzen: false,
    notiz: 'Erfundene Notiz',
    gewichte: {
      'erfunden-druecken': { kgText: '52,5', ergebnis: 'oben' },
      'erfunden-tragen': { kgText: '24', ergebnis: 'geschafft' },
    },
  });
  assert.deepEqual(ergebnis, {
    ok: true,
    schluessel: 'rueckmeldung/2026-12-29_erfunden-kraft',
    dokument: {
      schema: 1,
      datum: HEUTE,
      einheitId: 'erfunden-kraft',
      titel: 'Erfundene Kraft',
      art: 'kraft',
      ausweich: false,
      anstrengung: 7,
      schmerzen: false,
      notiz: 'Erfundene Notiz',
      uebungen: [
        { uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 52.5, von: 6, bis: 8, ergebnis: 'oben' },
        { uebung: 'erfunden-tragen', name: 'Erfundenes Tragen', kg: 24, anzahl: 2, ergebnis: 'geschafft' },
      ],
      gespeichert: '2026-12-29T18:30:00.000Z',
    },
  });
});

test('Kriterium 4: ein vorausgefülltes Gewicht ohne Ergebnis wird nie gespeichert, nie 0 kg', () => {
  const ergebnis = erstellen({
    anstrengung: 5,
    gewichte: {
      'erfunden-druecken': { kgText: '50' },
      'erfunden-tragen': { kgText: '24', ergebnis: 'oben' },
    },
  });
  assert.equal(ergebnis.ok, true);
  assert.deepEqual(ergebnis.dokument.uebungen, [], 'ohne passendes Ergebnis zählt keine Übung');
  const ohneEingaben = erstellen({ anstrengung: 5 });
  assert.deepEqual(ohneEingaben.dokument.uebungen, []);
  assert.doesNotMatch(JSON.stringify(ohneEingaben.dokument), /"kg":0\b/);
});

test('rueckmeldungErstellen: Fehler in der Reihenfolge des Formulars, nichts zum Speichern', () => {
  const ergebnis = erstellen({
    notiz: 'x'.repeat(NOTIZ_HOECHSTENS + 1),
    gewichte: {
      'erfunden-druecken': { kgText: '', ergebnis: 'mitte' },
      'erfunden-tragen': { kgText: '24,25', ergebnis: 'nicht' },
    },
  });
  assert.deepEqual(ergebnis, {
    ok: false,
    fehler: [
      { feld: 'anstrengung' },
      { feld: 'kg', uebung: 'erfunden-druecken' },
      { feld: 'kg', uebung: 'erfunden-tragen' },
      { feld: 'notiz' },
    ],
  });
  for (const anstrengung of [0, 11, 6.5, '7', null]) {
    assert.deepEqual(erstellen({ anstrengung }).fehler, [{ feld: 'anstrengung' }], String(anstrengung));
  }
});

test('Notiz: genau 2000 Zeichen gehen, darüber nicht, und sie bleibt unverändert Text', () => {
  const anfang = '  <b>Erfunden</b> & ';
  const notiz = `${anfang}${'a'.repeat(NOTIZ_HOECHSTENS - anfang.length)}`;
  assert.equal([...notiz].length, NOTIZ_HOECHSTENS);
  assert.equal(erstellen({ anstrengung: 3, notiz }).dokument.notiz, notiz, 'nicht gekürzt, nicht getrimmt');
  assert.equal(erstellen({ anstrengung: 3, notiz: `${notiz}!` }).ok, false);
  assert.equal(erstellen({ anstrengung: 3, notiz: 42 }).dokument.notiz, '');
});

test('Ausweichtraining: Titel und Übungen vom Ausweichtraining, Datum, id und art vom Kurs', () => {
  const kurs = einheitErfinden({
    id: 'erfundener-kurs',
    art: 'kurs',
    titel: 'Erfundener Kurs',
    schritte: [{ text: 'Kurs', dauerMin: 50 }],
    ausweich: { titel: 'Erfundenes Ausweichtraining', schritte: [{ text: 'Erfundene Kniebeuge', uebung: 'erfunden-kniebeuge', wiederholungen: { von: 8, bis: 10 }, gewicht: { kg: null } }] },
  });
  const { ok, schluessel, dokument } = erstellen({
    anstrengung: 6,
    gewichte: { 'erfunden-kniebeuge': { kgText: '40', ergebnis: 'unten' } },
  }, kurs, true);
  assert.equal(ok, true);
  assert.equal(schluessel, 'rueckmeldung/2026-12-29_erfundener-kurs');
  assert.equal(dokument.titel, 'Erfundenes Ausweichtraining');
  assert.equal(dokument.art, 'kurs');
  assert.equal(dokument.ausweich, true);
  assert.deepEqual(dokument.uebungen.map((u) => [u.uebung, u.kg, u.ergebnis]), [['erfunden-kniebeuge', 40, 'unten']]);
});

test('rueckmeldungErstellen: ohne gültige id oder ohne Ausweichtraining nur der Fehler «einheit»', () => {
  const einheit = { feld: 'einheit' };
  assert.deepEqual(erstellen({ anstrengung: 5 }, einheitErfinden({ id: 'Gross' })).fehler, [einheit]);
  assert.deepEqual(erstellen({ anstrengung: 5 }, einheitErfinden({ id: undefined })).fehler, [einheit]);
  assert.deepEqual(erstellen({ anstrengung: 5 }, einheitErfinden(), true).fehler, [einheit]);
  assert.deepEqual(erstellen({ anstrengung: 5 }, null).fehler, [einheit]);
});

test('Kriterium 8: «Schmerzen oder krank» bleibt vom Speichern bis zum Lesen erhalten', () => {
  const mit = erstellen({ anstrengung: 4, schmerzen: true });
  assert.equal(mit.dokument.schmerzen, true);
  assert.equal(rueckmeldungPruefen(mit.dokument).rueckmeldung.schmerzen, true);
  assert.equal(erstellen({ anstrengung: 4, schmerzen: 'ja' }).dokument.schmerzen, false, 'gespeichert wird nur true oder false');
  const gelesen = (schmerzen) => rueckmeldungPruefen({ datum: HEUTE, einheitId: 'erfunden', schmerzen }).rueckmeldung.schmerzen;
  assert.equal(gelesen(false), false);
  // Ungültig heisst unbekannt, nie «ohne Schmerzen»
  for (const x of ['ja', 1, 0, undefined, null]) assert.equal(gelesen(x), null, String(x));
});

test('rueckmeldungPruefen: neuere Version und unlesbare Dokumente', () => {
  assert.deepEqual(rueckmeldungPruefen({ schema: 2, datum: HEUTE, einheitId: 'erfunden' }), { zustand: 'zu-neu' });
  for (const daten of [null, 'x', [], {}, { datum: HEUTE }, { einheitId: 'erfunden' },
    { datum: '29.12.2026', einheitId: 'erfunden' }, { datum: HEUTE, einheitId: 'Erfunden' }]) {
    assert.deepEqual(rueckmeldungPruefen(daten), { zustand: 'unlesbar' }, JSON.stringify(daten));
  }
  assert.equal(rueckmeldungPruefen({ datum: HEUTE, einheitId: 'erfunden' }).zustand, 'ok', 'ohne schema gilt Version 1');
  assert.equal(rueckmeldungPruefen({ schema: 1, datum: HEUTE, einheitId: 'erfunden' }).zustand, 'ok');
  // Unbekanntes schema wird nie als Version 1 gelesen, damit es nie überschrieben wird
  for (const schema of ['2', '1', 0, 1.5, null, Number.NaN]) {
    assert.deepEqual(rueckmeldungPruefen({ schema, datum: HEUTE, einheitId: 'erfunden' }), { zustand: 'zu-neu' }, String(schema));
  }
});

test('rueckmeldungPruefen: Felder fallen einzeln weg, das Dokument bleibt unverändert', () => {
  const daten = Object.freeze({
    schema: 1,
    datum: HEUTE,
    einheitId: 'erfunden-kraft',
    titel: 42,
    art: 'tanzen',
    ausweich: 'ja',
    anstrengung: 7.5,
    notiz: ['kaputt'],
    gespeichert: 'gestern',
    uebungen: Object.freeze([
      Object.freeze({ uebung: 'erfunden-gut', name: 'Erfunden gut', kg: 50, anzahl: 'zwei', von: 6, bis: 8, ergebnis: 'oben' }),
      { uebung: 'ohne-kg', kg: 0, ergebnis: 'geschafft' },
      { uebung: 'zu-genau', kg: 50.25, ergebnis: 'geschafft' },
      { uebung: 'ohne-ergebnis', kg: 40 },
      { uebung: 'Gross', kg: 40, ergebnis: 'geschafft' },
      { uebung: 'oben-ohne-spanne', kg: 40, von: 8, ergebnis: 'oben' },
      { uebung: 'geschafft-mit-spanne', kg: 40, von: 6, bis: 8, ergebnis: 'geschafft' },
      'kaputt',
    ]),
  });
  const { zustand, rueckmeldung } = rueckmeldungPruefen(daten);
  assert.equal(zustand, 'ok');
  assert.deepEqual(rueckmeldung, {
    datum: HEUTE,
    einheitId: 'erfunden-kraft',
    titel: '',
    art: null,
    ausweich: false,
    anstrengung: null,
    schmerzen: null,
    notiz: '',
    uebungen: [{ uebung: 'erfunden-gut', name: 'Erfunden gut', kg: 50, anzahl: null, von: 6, bis: 8, ergebnis: 'oben' }],
    gespeichert: null,
  });
});

test('rueckmeldungPruefen: von und bis nur zusammen eine Spanne, bis nie allein', () => {
  const spanne = (von, bis, ergebnis) => rueckmeldungPruefen({
    datum: HEUTE, einheitId: 'erfunden', uebungen: [{ uebung: 'erfunden', kg: 40, von, bis, ergebnis }],
  }).rueckmeldung.uebungen.map((u) => [u.von, u.bis]);
  assert.deepEqual(spanne(6, 8, 'mitte'), [[6, 8]]);
  assert.deepEqual(spanne(8, undefined, 'geschafft'), [[8, null]], 'von allein ist ein Ziel ohne Spanne');
  // Ungültiges bis: beide fallen weg, darum passt nur noch ein Ergebnis ohne Spanne
  for (const [von, bis] of [[undefined, 8], [null, 8], [8, 6], [8, 8], [6, 'acht'], [6.5, 8], [0, 8]]) {
    assert.deepEqual(spanne(von, bis, 'geschafft'), [[null, null]], `${von}/${bis}`);
    assert.deepEqual(spanne(von, bis, 'oben'), [], `${von}/${bis} mit oben`);
  }
});

test('rueckmeldungPruefen: lange Notiz bleibt ganz, gültiger Zeitpunkt bleibt', () => {
  const notiz = 'n'.repeat(NOTIZ_HOECHSTENS + 500);
  const { rueckmeldung } = rueckmeldungPruefen({
    datum: HEUTE, einheitId: 'erfunden', notiz, gespeichert: '2026-12-29T18:30:00.000Z', anstrengung: 10, ausweich: true, art: 'kurs',
  });
  assert.equal(rueckmeldung.notiz, notiz);
  assert.equal(rueckmeldung.gespeichert, '2026-12-29T18:30:00.000Z');
  assert.equal(rueckmeldung.anstrengung, 10);
  assert.equal(rueckmeldung.ausweich, true);
  assert.equal(rueckmeldung.art, 'kurs');
  for (const zeit of ['2026-12-29', '2026-13-29T18:30:00.000Z', 1735497000000]) {
    assert.equal(rueckmeldungPruefen({ datum: HEUTE, einheitId: 'erfunden', gespeichert: zeit }).rueckmeldung.gespeichert, null, String(zeit));
  }
});
