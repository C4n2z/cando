// Tests der Regeln für den Trainingsbereich (Spec 002, Abschnitt 3).
// Alle Einheiten hier sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { testdatenErstellen } from '../src/testdaten.js';
import {
  OHNE_PLAN_KURZ, OHNE_PLAN_TITEL, ZUSTAND_WORT, dauerGeschaetztText, trainingBestimmen,
} from '../src/training.js';

const HEUTE = '2026-12-31';

test('dauerGeschaetztText: Schätzung bleibt erkennbar, ohne Dauer nie 0', () => {
  assert.equal(dauerGeschaetztText(45), 'ca. 45 min (geschätzt)');
  assert.equal(dauerGeschaetztText(59.6), 'ca. 60 min (geschätzt)');
  for (const leer of [undefined, null, 0, -1, Number.NaN, '45']) {
    assert.equal(dauerGeschaetztText(leer), 'Dauer unbekannt');
  }
});

test('trainingBestimmen: heute ohne Zustandswort', () => {
  const plan = [{ datum: HEUTE, titel: 'Erfundener Lauf', dauerMin: 40, erledigt: true, schritte: [] }];
  const training = trainingBestimmen(plan, HEUTE, HEUTE);
  assert.equal(training.art, 'training');
  assert.equal(training.tag, 'Heute');
  assert.equal(training.einheiten[0].zustand, 'heute');
  assert.equal(training.einheiten[0].zustandWort, null);
  assert.equal(training.einheiten[0].dauer, 'ca. 40 min (geschätzt)');
});

test('Kriterium 4: trainingBestimmen liefert pro Zustand das eigene Wort', () => {
  const plan = [
    { datum: '2026-12-28', titel: 'Erfunden A', erledigt: true },
    { datum: '2026-12-28', titel: 'Erfunden B', erledigt: false },
    { datum: '2026-12-28', titel: 'Erfunden C' },
    { datum: '2027-01-01', titel: 'Erfunden D', erledigt: true },
  ];
  const vergangen = trainingBestimmen(plan, '2026-12-28', HEUTE);
  assert.equal(vergangen.tag, 'Montag');
  assert.deepEqual(vergangen.einheiten.map((e) => [e.zustand, e.zustandWort]), [
    ['erledigt', ZUSTAND_WORT.erledigt],
    ['ausgelassen', ZUSTAND_WORT.ausgelassen],
    ['unbekannt', ZUSTAND_WORT.unbekannt],
  ]);
  const kommend = trainingBestimmen(plan, '2027-01-01', HEUTE);
  assert.deepEqual(kommend.einheiten.map((e) => [e.zustand, e.zustandWort]), [['geplant', 'Geplant']]);
});

test('trainingBestimmen: Ruhetag, leerer Plan und ohne Plan', () => {
  const plan = [{ datum: HEUTE, titel: 'Erfundener Lauf' }];
  assert.deepEqual(trainingBestimmen(plan, '2027-01-02', HEUTE), { art: 'ruhetag', tag: 'Samstag', einheiten: [] });
  assert.equal(trainingBestimmen([], HEUTE, HEUTE).art, 'ruhetag', 'leerer Plan ist ein Plan');
  for (const ohne of [null, undefined, 'kein Plan']) {
    assert.equal(trainingBestimmen(ohne, HEUTE, HEUTE).art, 'ohne-plan');
  }
  assert.equal(OHNE_PLAN_TITEL, 'Noch kein Plan da');
  assert.doesNotMatch(OHNE_PLAN_KURZ, /kein Plan/i, 'Satz wiederholt den Titel nicht');
});

test('trainingBestimmen: fehlende Angaben werden ersetzt, nie leer und nie 0', () => {
  const plan = [{
    datum: HEUTE,
    titel: '  ',
    schritte: [{ text: '', dauerMin: 10 }, { text: 'Erfundener Schritt' }, null, { text: 'Null', dauerMin: 0 }],
  }];
  const [einheit] = trainingBestimmen(plan, HEUTE, HEUTE).einheiten;
  assert.equal(einheit.titel, 'Einheit ohne Titel');
  assert.equal(einheit.dauer, 'Dauer unbekannt');
  assert.deepEqual(einheit.schritte, [
    { text: 'Schritt ohne Beschreibung', dauer: 'ca. 10 min' },
    { text: 'Erfundener Schritt', dauer: null },
    { text: 'Null', dauer: null },
  ]);
  for (const schritte of [undefined, null, 'x']) {
    assert.deepEqual(trainingBestimmen([{ datum: HEUTE, schritte }], HEUTE, HEUTE).einheiten[0].schritte, []);
  }
});

test('Testdaten: Fall ohne Zustand, vergangene Tage zeigen «Keine Daten»', () => {
  const { trainings } = testdatenErstellen(HEUTE, 'ohne-zustand');
  assert.ok(trainings.every((e) => !('erledigt' in e)));
  const montag = trainingBestimmen(trainings, '2026-12-28', HEUTE);
  assert.deepEqual(montag.einheiten.map((e) => e.zustand), ['unbekannt']);
  // Der normale Fall behält seine Angaben
  const normal = trainingBestimmen(testdatenErstellen(HEUTE).trainings, '2026-12-30', HEUTE);
  assert.deepEqual(normal.einheiten.map((e) => e.zustand), ['erledigt', 'ausgelassen']);
});

test('Kriterium 4: jeder Zustand hat in stil.css eine eigene Farbe und ein eigenes Symbol', () => {
  const css = readFileSync(new URL('../src/stil.css', import.meta.url), 'utf8');
  const regel = (wahl) => {
    const treffer = css.match(new RegExp(`\\n${wahl.replace(/[.:-]/g, '\\$&')} \\{([^}]*)\\}`));
    assert.ok(treffer, `Regel ${wahl} fehlt`);
    return treffer[1].replace(/\s+/g, ' ').trim();
  };
  const zustaende = ['erledigt', 'ausgelassen', 'geplant', 'unbekannt'];
  const farben = zustaende.map((z) => regel(`.etikett--${z}`));
  const symbole = zustaende.map((z) => regel(`.etikett--${z}::before`));
  assert.equal(new Set(farben).size, 4, 'Farben unterscheiden sich');
  assert.equal(new Set(symbole).size, 4, 'Symbole unterscheiden sich');
});
