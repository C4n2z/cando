// Tests der Regeln für Kraftübungen im Plan (Spec 006). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planPruefen } from '../src/plan.js';
import {
  kennungPruefen, kgGueltig, steigerungPruefen, uebungenSammeln,
} from '../src/uebung.js';

test('kennungPruefen: nur a-z, 0-9 und «-», 1 bis 40 Zeichen, nichts wird umgebaut', () => {
  for (const gut of ['bankdruecken', 'kh-rudern-2', 'a', '-', 'x'.repeat(40)]) {
    assert.equal(kennungPruefen(gut), gut);
  }
  for (const schlecht of ['Bankdruecken', 'bankdrücken', ' bank', 'bank ', 'bank_druecken', 'x'.repeat(41), '',
    7, null, undefined, {}, ['bank']]) {
    assert.equal(kennungPruefen(schlecht), null, JSON.stringify(schlecht));
  }
});

test('steigerungPruefen: 0,5 bis 20 mit höchstens einer Nachkommastelle, nie gerundet', () => {
  assert.equal(steigerungPruefen(2.5), 2.5);
  assert.equal(steigerungPruefen(0.5), 0.5);
  assert.equal(steigerungPruefen(20), 20);
  assert.equal(steigerungPruefen(0.1 + 0.2 + 0.2), 0.5, 'Rechenfehler zählen nicht als Stelle');
  for (const x of [1.25, 0.45, 0.4, 20.1, 0, -2.5, '2.5', Number.NaN, Infinity, null, undefined]) {
    assert.equal(steigerungPruefen(x), null, String(x));
  }
});

test('kgGueltig: 0,5 bis 500 kg, höchstens eine Nachkommastelle', () => {
  for (const kg of [0.5, 7.5, 52.5, 500]) assert.equal(kgGueltig(kg), true, String(kg));
  for (const kg of [0, 0.3, 0.4, 52.25, 500.1, 600, -5, '50', Number.NaN, null]) {
    assert.equal(kgGueltig(kg), false, String(kg));
  }
});

test('uebungenSammeln: Schritte und Teile mit Kennung und Gewicht', () => {
  const uebungen = uebungenSammeln([
    { text: 'Erfundenes Drücken', uebung: 'erfunden-druecken', steigerung: 2.5, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg: 52.5 } },
    { text: 'Ohne Kennung', gewicht: { kg: 20 } },
    { text: 'Ohne Gewicht', uebung: 'ohne-gewicht', wiederholungen: { von: 10 } },
    { text: 'Falsche Kennung', uebung: 'Gross', gewicht: { kg: 20 } },
    'kaputt',
    {
      text: 'Erfundener Zirkel',
      runden: 3,
      teile: [
        { text: 'Erfundenes Rudern', uebung: 'erfunden-rudern', wiederholungen: { von: 10 }, gewicht: { kg: null, anzahl: 2 } },
        null,
      ],
    },
  ]);
  assert.deepEqual(uebungen, [
    { uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 52.5, anzahl: null, von: 6, bis: 8, steigerung: 2.5 },
    { uebung: 'erfunden-rudern', name: 'Erfundenes Rudern', kg: null, anzahl: 2, von: 10, bis: null, steigerung: null },
  ]);
  assert.deepEqual(uebungenSammeln('kaputt'), []);
  assert.deepEqual(uebungenSammeln(undefined), []);
});

test('uebungenSammeln: kommt eine Übung mehrmals vor, zählt der letzte Schritt an seiner Stelle', () => {
  const uebungen = uebungenSammeln([
    { text: 'Erstes Mal', uebung: 'erfunden-a', gewicht: { kg: 40 } },
    { text: 'Andere', uebung: 'erfunden-b', gewicht: { kg: 10 } },
    { text: 'Zweites Mal', uebung: 'erfunden-a', wiederholungen: { von: 8, bis: 10 }, gewicht: { kg: 35 } },
  ]);
  assert.deepEqual(uebungen.map((u) => [u.uebung, u.name, u.kg]), [
    ['erfunden-b', 'Andere', 10],
    ['erfunden-a', 'Zweites Mal', 35],
  ]);
});

test('uebungenSammeln: ein ungültiges Gewicht aus dem Plan wird null, nie gerundet (Kriterium 4)', () => {
  for (const gewicht of [{}, { kg: 0 }, { kg: 0.3 }, { kg: 52.25 }, { kg: 600 }, { kg: '50' }]) {
    const [uebung] = uebungenSammeln([{ uebung: 'erfunden', gewicht }]);
    assert.equal(uebung.kg, null, JSON.stringify(gewicht));
  }
  assert.equal(uebungenSammeln([{ uebung: 'erfunden', gewicht: { kg: 52.5 } }])[0].kg, 52.5);
});

test('planPruefen: Einheit und Ausweichtraining haben ihre Übungen', () => {
  const { einheiten } = planPruefen({
    schema: 1,
    einheiten: [{
      id: 'erfundener-kurs',
      datum: '2026-12-29',
      art: 'kurs',
      titel: 'Erfundener Kurs',
      schritte: [{ text: 'Kurs', dauerMin: 50 }],
      ausweich: { titel: 'Erfundenes Ausweichtraining', schritte: [{ text: 'Erfundene Kniebeuge', uebung: 'erfunden-kniebeuge', gewicht: { kg: 60 } }] },
    }],
  }, '2026-12-29');
  assert.deepEqual(einheiten[0].uebungen, []);
  assert.deepEqual(einheiten[0].ausweich.uebungen.map((u) => u.uebung), ['erfunden-kniebeuge']);
});
