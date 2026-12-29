// Tests der Regeln für den Trainingsbereich (Spec 002, Abschnitt 3).
// Alle Einheiten hier sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { testdatenErstellen } from '../src/testdaten.js';
import {
  AUSWEICH_KNOPF, KURS_OHNE_SCHRITTE_SATZ, OHNE_PLAN_KURZ, OHNE_PLAN_TITEL, OHNE_SCHRITTE_SATZ, ZURUECK_KNOPF, ZUSTAND_WORT,
  ZU_NEU_SATZ, ZU_NEU_TUN, dauerGeschaetztText, einheitSchluessel, tageszeileBestimmen, trainingBestimmen, wochenplanBestimmen,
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

// «Kurs fällt aus?» (Spec 004, Abschnitt 5). Alle Einheiten sind erfunden.
const MI = '2026-12-30';
/** Erfundener Kurs mit Ausweichtraining an einem Tag. */
const kursMit = (datum, ausweich, weiteres = {}) => ({
  id: 'erfunden-kurs', datum, art: 'kurs', titel: 'Erfundener Kurs', dauerMin: 60, herkunft: 'cando',
  warum: 'Erfundener Grund für den Kurs.', quellen: [{ text: 'Erfundene Kursquelle' }],
  schritte: [{ text: 'Erfundener Kursschritt', dauerMin: 60 }], ausweich, ...weiteres,
});
const AUSWEICH = {
  titel: 'Erfundenes Ausweichtraining', dauerMin: 45, herkunft: 'athletedata', warum: 'Erfundener Grund für den Ersatz.',
  schritte: [{ text: 'Erfundener Ersatzschritt', dauerMin: 45 }],
};

test('Kurs fällt aus: Knopf nur mit Ausweichtraining und nur heute oder an kommenden Tagen', () => {
  const plan = geprueft([
    kursMit('2026-12-30', AUSWEICH),
    kursMit('2026-12-31', AUSWEICH, { id: 'heute' }),
    kursMit('2027-01-01', AUSWEICH, { id: 'morgen' }),
    kursMit('2027-01-01', undefined, { id: 'ohne' }),
  ]);
  const knopf = (tag) => trainingBestimmen(plan, tag, HEUTE).einheiten.map((e) => e.ausweichKnopf);
  assert.deepEqual(knopf('2026-12-30'), [null], 'vergangener Tag: kein Knopf');
  assert.deepEqual(knopf('2026-12-31'), [AUSWEICH_KNOPF]);
  assert.deepEqual(knopf('2027-01-01'), [AUSWEICH_KNOPF, null], 'ohne Ausweichtraining kein Knopf');
  assert.equal(AUSWEICH_KNOPF, 'Kurs fällt aus?');
  assert.equal(ZURUECK_KNOPF, 'Zurück zum Kurs');
});

test('Kurs fällt aus: Wahl zeigt das Ausweichtraining, Zustand bleibt, «Statt» nennt den Kurs', () => {
  const plan = geprueft([kursMit(HEUTE, AUSWEICH)]);
  const [kurs] = trainingBestimmen(plan, HEUTE, HEUTE).einheiten;
  assert.equal(kurs.titel, 'Erfundener Kurs');
  assert.equal(kurs.stattTitel, null);
  const [statt] = trainingBestimmen(plan, HEUTE, HEUTE, new Set([kurs.schluessel])).einheiten;
  assert.equal(statt.titel, 'Erfundenes Ausweichtraining');
  assert.equal(statt.dauer, 'ca. 45 min (geschätzt)');
  assert.deepEqual(statt.schritte.map((s) => s.text), ['Erfundener Ersatzschritt']);
  assert.equal(statt.warum.satz, 'Erfundener Grund für den Ersatz.');
  assert.equal(statt.warum.herkunft, 'Vorschlag von athletedata, von CanDo geprüft');
  assert.equal(statt.stattTitel, 'Erfundener Kurs');
  assert.equal(statt.ausweichKnopf, ZURUECK_KNOPF);
  assert.equal(statt.zustand, 'heute');
  assert.equal(statt.zustandWort, null);
  // Kommender Tag: Zustand «Geplant» bleibt beim Ausweichtraining
  const kommend = geprueft([kursMit('2027-01-01', AUSWEICH)]);
  const [geplant] = trainingBestimmen(kommend, '2027-01-01', HEUTE, new Set(['id:erfunden-kurs'])).einheiten;
  assert.equal(geplant.titel, 'Erfundenes Ausweichtraining');
  assert.equal(geplant.zustandWort, 'Geplant');
});

test('Kurs fällt aus: an einem vergangenen Tag gilt eine Wahl nicht', () => {
  const plan = geprueft([kursMit(MI, AUSWEICH)]);
  const [einheit] = trainingBestimmen(plan, MI, HEUTE, new Set(['id:erfunden-kurs'])).einheiten;
  assert.equal(einheit.titel, 'Erfundener Kurs');
  assert.equal(einheit.stattTitel, null);
  assert.equal(einheit.ausweichKnopf, null);
});

test('Kurs fällt aus: nichts wird vom Kurs geliehen (Regel 7)', () => {
  const statt = (ausweich) => {
    const plan = geprueft([kursMit(HEUTE, ausweich)]);
    return trainingBestimmen(plan, HEUTE, HEUTE, new Set(['id:erfunden-kurs'])).einheiten[0];
  };
  const { warum, herkunft, ...ohneWarum } = AUSWEICH;
  assert.equal(statt(ohneWarum).warum, null, 'kein «Warum?», keine Herkunft und keine Quelle vom Kurs');
  const { dauerMin, ...ohneDauer } = AUSWEICH;
  assert.equal(statt(ohneDauer).dauer, 'Dauer unbekannt', 'nicht die 60 min vom Kurs');
  const { titel, ...ohneTitel } = AUSWEICH;
  assert.equal(statt(ohneTitel).titel, 'Einheit ohne Titel');
  const { schritte, ...ohneSchritte } = AUSWEICH;
  const leer = statt(ohneSchritte);
  assert.deepEqual(leer.schritte, []);
  assert.equal(leer.ohneSchritteSatz, OHNE_SCHRITTE_SATZ, 'nicht der Satz zum Kurs');
  // Auch ungeprüft: ein leeres Ausweichtraining übernimmt nichts
  const [ungeprueft] = trainingBestimmen([kursMit(HEUTE, {})], HEUTE, HEUTE, new Set(['id:erfunden-kurs'])).einheiten;
  assert.deepEqual([ungeprueft.titel, ungeprueft.dauer, ungeprueft.schritte, ungeprueft.warum],
    ['Einheit ohne Titel', 'Dauer unbekannt', [], null]);
});

test('Kurs fällt aus: Körperbild nur aus der Belastung des Ausweichtrainings (Spec 005)', () => {
  const KURS_BELASTUNG = { gesaess: 2, schultern: 1 };
  const wahl = new Set(['id:erfunden-kurs']);
  const zeigen = (ausweich, gewaehlt) => trainingBestimmen(
    geprueft([kursMit(HEUTE, ausweich, { belastung: KURS_BELASTUNG })]), HEUTE, HEUTE, gewaehlt,
  ).einheiten[0].belastung;
  assert.deepEqual(zeigen(AUSWEICH, new Set()).worte, ['Viel: Gesäss', 'Etwas: Schultern'], 'Kurs zeigt seine eigene');
  assert.equal(zeigen(AUSWEICH, wahl), null, 'Ausweichtraining ohne Belastung: kein Körperbild');
  assert.equal(zeigen({ ...AUSWEICH, belastung: { knie: 2, brust: 'viel' } }, wahl), null, 'nur ungültige: kein Körperbild');
  assert.deepEqual(zeigen({ ...AUSWEICH, belastung: { waden: 2 } }, wahl).worte, ['Viel: Waden']);
  // Auch ungeprüft: ein leeres Ausweichtraining übernimmt die Belastung des Kurses nicht
  const [ungeprueft] = trainingBestimmen([kursMit(HEUTE, {}, { belastung: KURS_BELASTUNG })], HEUTE, HEUTE, wahl).einheiten;
  assert.equal(ungeprueft.belastung, null);
});

test('Kurs fällt aus: Schlüssel über die id, auch wenn sich die Reihenfolge ändert', () => {
  assert.equal(einheitSchluessel({ id: ' a ' }, HEUTE, 0), 'id:a');
  assert.equal(einheitSchluessel({ id: '' }, HEUTE, 1), `${HEUTE}#1`);
  assert.equal(einheitSchluessel({}, HEUTE, 2), `${HEUTE}#2`);
  const a = kursMit(HEUTE, AUSWEICH, { id: 'a' });
  const b = kursMit(HEUTE, { ...AUSWEICH, titel: 'Erfundener Ersatz B' }, { id: 'b', titel: 'Erfundener Kurs B' });
  const wahl = new Set(['id:a']);
  const titel = (plan) => trainingBestimmen(geprueft(plan), HEUTE, HEUTE, wahl).einheiten.map((e) => e.titel);
  assert.deepEqual(titel([a, b]), ['Erfundenes Ausweichtraining', 'Erfundener Kurs B']);
  assert.deepEqual(titel([b, a]), ['Erfundener Kurs B', 'Erfundenes Ausweichtraining'], 'Wahl folgt der Einheit');
});

test('Kurs ohne Schritte: «Training nach Anleitung im Kurs.», andere Einheiten den bisherigen Satz', () => {
  const plan = geprueft([
    { datum: HEUTE, art: 'kurs', titel: 'Erfundener Kurs' },
    { datum: HEUTE, art: 'kraft', titel: 'Erfundene Kraft' },
    { datum: HEUTE, titel: 'Erfunden ohne Art' },
  ]);
  assert.deepEqual(trainingBestimmen(plan, HEUTE, HEUTE).einheiten.map((e) => e.ohneSchritteSatz),
    [KURS_OHNE_SCHRITTE_SATZ, OHNE_SCHRITTE_SATZ, OHNE_SCHRITTE_SATZ]);
  assert.equal(KURS_OHNE_SCHRITTE_SATZ, 'Training nach Anleitung im Kurs.');
});

test('Tageszeile nennt das gezeigte Training', () => {
  const plan = geprueft([kursMit(HEUTE, AUSWEICH), { datum: HEUTE, titel: 'Erfundene Mobilität' }]);
  assert.equal(tageszeileBestimmen(plan, HEUTE, HEUTE), 'Heute: Erfundener Kurs, Erfundene Mobilität');
  assert.equal(tageszeileBestimmen(plan, HEUTE, HEUTE, new Set(['id:erfunden-kurs'])),
    'Heute: Erfundenes Ausweichtraining, Erfundene Mobilität');
});
