// Tests der Regeln für die Belastung (Spec 005, Abschnitt 3). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BELASTUNG_SATZ, BEREICHE, belastungPruefen } from '../src/belastung.js';
import { planPruefen } from '../src/plan.js';

const HEUTE = '2026-12-31';

test('Bereiche in der Reihenfolge und mit den Worten der Spec', () => {
  assert.deepEqual(BEREICHE.map((b) => b.schluessel), [
    'brust', 'bauch', 'schultern', 'bizeps', 'trizeps', 'unterarme', 'ruecken', 'unterruecken', 'gesaess',
    'oberschenkel', 'beinrueckseite', 'waden',
  ]);
  assert.deepEqual(BEREICHE.map((b) => b.wort), [
    'Brust', 'Bauch', 'Schultern', 'Bizeps', 'Trizeps', 'Unterarme', 'Rücken', 'unterer Rücken', 'Gesäss',
    'Oberschenkel', 'Beinrückseite', 'Waden',
  ]);
  assert.equal(BELASTUNG_SATZ, 'Grobe Einschätzung, keine Messung.');
});

test('Kriterium 7: Belastung steht in Worten, «Viel» zuerst, Reihenfolge der Spec', () => {
  // Absichtlich in anderer Reihenfolge geschrieben: die Worte folgen trotzdem der Spec
  const b = belastungPruefen({ oberschenkel: 2, ruecken: 1, gesaess: 2, schultern: 1 });
  assert.deepEqual(b.viel, ['Gesäss', 'Oberschenkel']);
  assert.deepEqual(b.etwas, ['Schultern', 'Rücken']);
  assert.deepEqual(b.worte, ['Viel: Gesäss, Oberschenkel', 'Etwas: Schultern, Rücken']);
  assert.equal(b.stufen.gesaess, 2);
  assert.equal(b.stufen.schultern, 1);
  assert.equal(b.stufen.brust, 0);
  assert.deepEqual(Object.keys(b.stufen), BEREICHE.map((x) => x.schluessel), 'alle 12 Bereiche');
});

test('Kriterium 7: eine leere Zeile fehlt, «unterer Rücken» bleibt klein', () => {
  assert.deepEqual(belastungPruefen({ unterruecken: 2 }).worte, ['Viel: unterer Rücken']);
  assert.deepEqual(belastungPruefen({ waden: 1, unterruecken: 1 }).worte, ['Etwas: unterer Rücken, Waden']);
});

test('Kriterium 6: ohne Belastung oder ohne gültigen Bereich gibt es kein Körperbild', () => {
  for (const roh of [undefined, null, 'viel', 2, true, [], [{ brust: 2 }], {}]) {
    assert.equal(belastungPruefen(roh), null, JSON.stringify(roh));
  }
  assert.equal(belastungPruefen({ brust: 0, bauch: 3, waden: '2', ruecken: true, knie: 2 }), null);
});

test('Kriterium 6: ungültige Werte und unbekannte Bereiche fallen einzeln weg', () => {
  const b = belastungPruefen({
    brust: 2, bauch: '2', schultern: 1.5, bizeps: 0, trizeps: 3, unterarme: -1, ruecken: NaN,
    unterruecken: null, gesaess: [2], oberschenkel: { stufe: 2 }, beinrueckseite: true, waden: 1,
    knie: 2, Brust: 2, hals: 1,
  });
  assert.deepEqual(b.worte, ['Viel: Brust', 'Etwas: Waden']);
  assert.equal(Object.values(b.stufen).filter((s) => s !== 0).length, 2);
});

test('Kriterium 6: geerbte Schlüssel zählen nicht, das Dokument bleibt unverändert', () => {
  const geerbt = Object.create({ brust: 2 });
  assert.equal(belastungPruefen(geerbt), null);
  const roh = JSON.parse('{"__proto__": {"bauch": 2}, "waden": 1}');
  const kopie = JSON.stringify(roh);
  assert.deepEqual(belastungPruefen(roh).worte, ['Etwas: Waden']);
  assert.equal(JSON.stringify(roh), kopie);
  const eingefroren = Object.freeze({ brust: 1 });
  assert.deepEqual(belastungPruefen(eingefroren).worte, ['Etwas: Brust']);
});

test('Kriterium 6: kaputte Belastung bricht den Plan nicht', () => {
  const geprueft = planPruefen({
    schema: 1,
    einheiten: [
      { datum: HEUTE, titel: 'Erfundene Einheit A', belastung: 'kaputt', schritte: [{ text: 'Erfundener Schritt', dauerMin: 5 }] },
      { datum: HEUTE, titel: 'Erfundene Einheit B', belastung: { brust: 2, knie: 9 } },
      { datum: HEUTE, titel: 'Erfundene Einheit C' },
    ],
  }, HEUTE);
  assert.equal(geprueft.zustand, 'ok');
  const [a, b, c] = geprueft.einheiten;
  assert.equal(a.belastung, null);
  assert.equal(a.schritte.length, 1, 'der Rest der Einheit bleibt');
  assert.deepEqual(b.belastung.worte, ['Viel: Brust'], 'jede Einheit hat ihre eigene Belastung');
  assert.equal(c.belastung, null);
});
