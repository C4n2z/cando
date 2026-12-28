// Tests der Regeln für den Trainingsbereich (Spec 002, Abschnitt 3).
// Alle Einheiten hier sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { testdatenErstellen } from '../src/testdaten.js';
import {
  OHNE_PLAN_KURZ, OHNE_PLAN_TITEL, ZUSTAND_WORT, ZU_NEU_SATZ, ZU_NEU_TUN, dauerGeschaetztText, trainingBestimmen, wochenplanBestimmen,
} from '../src/training.js';

/** Erfundene Einheiten, geprüft wie aus dem Datenspeicher. */
const geprueft = (einheiten, heute = '2026-12-31') => wochenplanBestimmen({ schema: 1, einheiten }, heute).einheiten;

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
  const plan = geprueft([{
    datum: HEUTE,
    titel: '  ',
    schritte: [{ text: '', dauerMin: 10 }, { text: 'Erfundener Schritt' }, null, { text: 'Null', dauerMin: 0 }],
  }]);
  const [einheit] = trainingBestimmen(plan, HEUTE, HEUTE).einheiten;
  assert.equal(einheit.titel, 'Einheit ohne Titel');
  assert.equal(einheit.dauer, 'Dauer unbekannt');
  assert.deepEqual(einheit.schritte.map((s) => [s.text, s.angaben.map((a) => a.text.replaceAll(' ', ' '))]), [
    ['Schritt ohne Beschreibung', ['10 min']],
    ['Erfundener Schritt', []],
    ['Null', []],
  ]);
  for (const schritte of [undefined, null, 'x']) {
    assert.deepEqual(trainingBestimmen(geprueft([{ datum: HEUTE, schritte }]), HEUTE, HEUTE).einheiten[0].schritte, []);
    assert.deepEqual(trainingBestimmen([{ datum: HEUTE, schritte }], HEUTE, HEUTE).einheiten[0].schritte, [], 'auch ungeprüft');
  }
});

test('trainingBestimmen: «Warum?» mit Satz, Quellen und Herkunft, sonst null', () => {
  const plan = geprueft([
    { datum: HEUTE, titel: 'A', warum: 'Erfundener Grund.', herkunft: 'cando', quellen: [{ text: 'Erfundene Quelle', url: 'https:' + '//example.org/a' }] },
    { datum: HEUTE, titel: 'B', warum: 'Erfundener Grund ohne Herkunft.' },
    { datum: HEUTE, titel: 'C', warum: 'Erfundener Grund.', herkunft: 'irgendwer' },
    { datum: HEUTE, titel: 'D', herkunft: 'cando', quellen: [{ text: 'Erfundene Quelle', url: 'https:' + '//example.org/d' }] },
    { datum: HEUTE, titel: 'E', warum: '   ' },
  ]);
  const [a, b, c, d, e] = trainingBestimmen(plan, HEUTE, HEUTE).einheiten.map((einheit) => einheit.warum);
  assert.deepEqual(a, { satz: 'Erfundener Grund.', quellen: [{ text: 'Erfundene Quelle', url: 'https:' + '//example.org/a' }], herkunft: 'Plan von CanDo' });
  assert.deepEqual(b, { satz: 'Erfundener Grund ohne Herkunft.', quellen: [], herkunft: null }, 'Herkunft wird nie erfunden');
  assert.equal(c.herkunft, null, 'unbekannte Herkunft fällt weg');
  assert.equal(d, null, 'ohne Satz kein «Warum?»');
  assert.equal(e, null, 'leerer Satz zählt nicht');
});

test('wochenplanBestimmen: ok, zu neu, unlesbar und ohne Plan', () => {
  assert.equal(wochenplanBestimmen({ schema: 1, einheiten: [] }, HEUTE).zustand, 'ok');
  assert.deepEqual(wochenplanBestimmen({ schema: 2, einheiten: [] }, HEUTE), { zustand: 'zu-neu', einheiten: null });
  assert.equal(ZU_NEU_SATZ, 'Dieser Plan braucht eine neuere Version der App.', 'Satz aus Spec 004');
  assert.match(ZU_NEU_TUN, /Claude im Chat/, 'sagt, was man tun kann');
  for (const plan of [null, undefined, 'kaputt', { schema: 1 }]) {
    assert.deepEqual(wochenplanBestimmen(plan, HEUTE), { zustand: 'ohne-plan', einheiten: null }, String(plan));
  }
  const einheiten = wochenplanBestimmen(testdatenErstellen(HEUTE).plan, HEUTE).einheiten;
  assert.ok(einheiten.every((einheit) => Array.isArray(einheit.schritte)), 'Einheiten sind geprüft');
});

test('Testdaten: Fall ohne Zustand, vergangene Tage zeigen «Keine Daten»', () => {
  const trainings = geprueft(testdatenErstellen(HEUTE, 'ohne-zustand').plan.einheiten);
  assert.ok(testdatenErstellen(HEUTE, 'ohne-zustand').plan.einheiten.every((e) => !('erledigt' in e)));
  const montag = trainingBestimmen(trainings, '2026-12-28', HEUTE);
  assert.deepEqual(montag.einheiten.map((e) => e.zustand), ['unbekannt']);
  // Der normale Fall behält seine Angaben
  const normal = trainingBestimmen(geprueft(testdatenErstellen(HEUTE).plan.einheiten), '2026-12-30', HEUTE);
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
