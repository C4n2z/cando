// Tests der Regeln für den Trainingsplan (Spec 004). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tageVerschieben } from '../src/datum.js';
import {
  HERKUNFT_TEXT, linkPruefen, planPruefen, planSchluessel, quellenPruefen,
} from '../src/plan.js';
import { schrittBestimmen } from '../src/schritt.js';
import { testdatenErstellen } from '../src/testdaten.js';

const HEUTE = '2026-12-31';

test('Kriterium 1: Schlüssel ist der Montag der Woche, auch am Sonntag und über den Jahreswechsel', () => {
  assert.equal(planSchluessel('2026-12-28'), 'plan/2026-12-28');
  assert.equal(planSchluessel('2026-12-31'), 'plan/2026-12-28');
  assert.equal(planSchluessel('2027-01-01'), 'plan/2026-12-28');
  assert.equal(planSchluessel('2027-01-03'), 'plan/2026-12-28', 'Sonntag gehört zur Woche davor');
  assert.equal(planSchluessel('2027-01-04'), 'plan/2027-01-04');
  assert.equal(planSchluessel('2030-01-13'), 'plan/2030-01-07');
});

test('Kriterium 8: nur https-Adressen werden Links', () => {
  assert.equal(linkPruefen('https://example.org/erfunden'), 'https://example.org/erfunden');
  assert.equal(linkPruefen('  https://example.org/a  '), 'https://example.org/a');
  for (const url of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'http://example.org', 'data:text/html,x',
    'https:example.org', 'https://', 'HTTPS://example.org', '//example.org', 'example.org', '', null, 7]) {
    assert.equal(linkPruefen(url), null, String(url));
  }
  assert.deepEqual(quellenPruefen([
    { text: 'Erfundene Quelle', url: 'https://example.org/q' },
    { text: 'Unsicher', url: 'javascript:alert(1)' },
    { url: 'http://example.org/nur-adresse' },
    { text: '', url: '' },
    'kaputt',
  ]), [
    { text: 'Erfundene Quelle', url: 'https://example.org/q' },
    { text: 'Unsicher', url: null },
    { text: 'http://example.org/nur-adresse', url: null },
  ]);
  assert.deepEqual(quellenPruefen('keine Liste'), []);
});

test('planPruefen: neuere Version, unlesbare Daten, fehlendes schema', () => {
  assert.deepEqual(planPruefen({ schema: 2, einheiten: [] }, HEUTE), { zustand: 'zu-neu' });
  for (const daten of [null, undefined, 'Plan', [], { schema: 1 }, { schema: 1, einheiten: 'viele' }]) {
    assert.deepEqual(planPruefen(daten, HEUTE), { zustand: 'unlesbar' }, JSON.stringify(daten));
  }
  assert.equal(planPruefen({ einheiten: [] }, HEUTE).zustand, 'ok', 'ohne schema gilt Version 1');
  assert.equal(planPruefen({ schema: 1, einheiten: [], stand: '2026-12-27' }, HEUTE).stand, '2026-12-27');
  assert.equal(planPruefen({ schema: 1, einheiten: [], stand: 'gestern' }, HEUTE).stand, null);
});

test('Kriterium 6: planPruefen behält gute Einheiten, auch wenn andere kaputt sind', () => {
  const daten = Object.freeze({
    schema: 1,
    unbekannt: 'wird ignoriert',
    einheiten: Object.freeze([
      null,
      'kaputt',
      { datum: '2027-01-04', titel: 'Nächste Woche' },
      { datum: 'Donnerstag', titel: 'Kein Datum' },
      {
        id: 'erfunden-1', datum: HEUTE, kurz: ' Lauf ', art: 'tanz', titel: ' Erfundener Lauf ', dauerMin: 'lang',
        erledigt: 'ja', herkunft: 'toString', warum: '   ', quellen: 'keine', schritte: [null, { text: 'Gut', dauerMin: 10 }],
        ausweich: 'keins', neuesFeld: true,
      },
    ]),
  });
  const plan = planPruefen(daten, HEUTE);
  assert.equal(plan.einheiten.length, 1);
  const [einheit] = plan.einheiten;
  assert.equal(einheit.titel, 'Erfundener Lauf');
  assert.equal(einheit.kurz, 'Lauf');
  assert.equal(einheit.art, null);
  assert.equal(einheit.dauerMin, null);
  assert.equal(einheit.erledigt, null);
  assert.equal(einheit.herkunft, null);
  assert.equal(einheit.warum, null);
  assert.deepEqual(einheit.quellen, []);
  assert.equal(einheit.ausweich, null);
  assert.deepEqual(einheit.schritte.map((s) => s.text), ['Gut']);
  assert.equal('neuesFeld' in einheit, false);
});

test('planPruefen: Herkunft, Ausweichtraining und Startgewicht', () => {
  const plan = planPruefen({
    schema: 1,
    einheiten: [{
      id: 'erfunden-kurs', datum: HEUTE, kurz: 'Kurs', art: 'kurs', titel: 'Erfundener Kurs', herkunft: 'angepasst',
      erledigt: true, schritte: [],
      ausweich: {
        id: 'wird-ignoriert', datum: '2030-01-01', kurz: 'Aus', art: 'lauf', titel: 'Erfundenes Ausweichtraining',
        herkunft: 'cando', schritte: [{ text: 'Station', gewicht: { kg: null } }], ausweich: { titel: 'zu tief' },
      },
    }],
  }, HEUTE);
  const [kurs] = plan.einheiten;
  assert.equal(kurs.herkunft, HERKUNFT_TEXT.angepasst);
  assert.equal(kurs.gewichtUnbekannt, false);
  const { ausweich } = kurs;
  assert.equal(ausweich.titel, 'Erfundenes Ausweichtraining');
  assert.equal(ausweich.datum, HEUTE, 'Datum vom Kurs');
  assert.equal(ausweich.id, null);
  assert.equal(ausweich.kurz, '');
  assert.equal(ausweich.art, null);
  assert.equal(ausweich.ausweich, null);
  assert.equal(ausweich.herkunft, 'Plan von CanDo');
  assert.equal(ausweich.gewichtUnbekannt, true);
  assert.deepEqual(HERKUNFT_TEXT, {
    cando: 'Plan von CanDo',
    angepasst: 'Vorschlag von athletedata, von CanDo angepasst',
    athletedata: 'Vorschlag von athletedata, von CanDo geprüft',
  });
});

test('Testdaten: neuer Aufbau, erfunden, planPruefen lässt nichts weg', () => {
  const daten = testdatenErstellen(HEUTE);
  assert.equal(daten.erfunden, true);
  assert.equal(daten.plan.schema, 1);
  assert.equal(daten.plan.montag, '2026-12-28');
  assert.equal('trainings' in daten, false, 'die alte Liste ist weg, die Startseite liest den Plan');
  const plan = planPruefen(daten.plan, HEUTE);
  assert.equal(plan.zustand, 'ok');
  assert.equal(plan.stand, '2026-12-27');
  assert.equal(plan.einheiten.length, daten.plan.einheiten.length);

  // Jedes Feld eines Schritts der Testdaten ergibt eine Angabe: nichts ist ungültig.
  // Ausnahme: Ohne Teile ziehen die Runden die erste Menge an sich («3 × 3 km»).
  const FELDER = ['runden', 'distanzM', 'wiederholungen', 'gewicht', 'pace', 'steigungProzent', 'puls', 'anstrengung',
    'reserve', 'pause', 'hinweis'];
  const schritte = daten.plan.einheiten.flatMap((e) => [...e.schritte, ...(e.ausweich?.schritte ?? [])]);
  for (const roh of schritte.flatMap((s) => [s, ...(s.teile ?? [])])) {
    const hatMenge = Boolean(roh.dauerMin || roh.dauerSek || roh.distanzM || roh.wiederholungen);
    const zusammen = roh.runden && !roh.teile && hatMenge ? 1 : 0;
    const erwartet = FELDER.filter((f) => f in roh).length + (roh.dauerMin || roh.dauerSek ? 1 : 0) - zusammen;
    assert.equal(schrittBestimmen(roh).angaben.length, erwartet, roh.text);
  }
  assert.deepEqual(new Set(plan.einheiten.map((e) => e.herkunft).filter(Boolean)), new Set(Object.values(HERKUNFT_TEXT)));
  assert.ok(plan.einheiten.some((e) => e.gewichtUnbekannt), 'ein Gewicht ist unbekannt');
  assert.ok(plan.einheiten.some((e) => e.ausweich), 'ein Ausweichtraining');
  const quellen = plan.einheiten.flatMap((e) => e.quellen);
  assert.ok(quellen.every((q) => q.text.startsWith('Erfundene Quelle')));
  assert.ok(quellen.some((q) => q.url === null), 'eine Quelle ohne Link');
  assert.ok(quellen.filter((q) => q.url).every((q) => q.url.startsWith('https://example.org/')));
  assert.equal(testdatenErstellen(HEUTE, 'ohne-plan').plan, null);
});

test('Testdaten und Planungsregeln 2 und 8: Abstand zum Kurs, locker vor dem langen Lauf', () => {
  const { einheiten } = testdatenErstellen(HEUTE).plan;
  const finden = (id) => {
    const einheit = einheiten.find((e) => e.id === id);
    assert.ok(einheit, `Einheit ${id} fehlt in den Testdaten`);
    return einheit;
  };
  const kurs = finden('erfunden-kurs');
  const intervalle = finden('erfunden-intervalle');
  const lang = finden('erfunden-lang');
  assert.ok(kurs.ausweich, 'Kurs hat ein Ausweichtraining');
  assert.equal(kurs.art, 'kurs');

  // Abstand in Kalendertagen, in beide Richtungen: auch bis zum Kurs der Folgewoche
  const tage = (von, bis) => (Date.parse(bis) - Date.parse(von)) / 86_400_000;
  assert.ok(tage(kurs.datum, intervalle.datum) >= 2, 'Regel 2: Kurs → Intervalle');
  assert.ok(tage(intervalle.datum, tageVerschieben(kurs.datum, 7)) >= 2, 'Regel 2: Intervalle → nächster Kurs');

  const vortag = tageVerschieben(lang.datum, -1);
  const amVortag = einheiten.filter((e) => e.datum === vortag);
  assert.ok(amVortag.every((e) => !['kraft', 'kurs'].includes(e.art)), 'Regel 8: kein schweres Training am Vortag');
});

test('Testdaten: Fälle für Runde mit Teilen, ohne Schritte und zu neuen Plan', () => {
  const normal = testdatenErstellen(HEUTE).plan.einheiten;
  const teile = testdatenErstellen(HEUTE, 'runde-mit-teilen').plan.einheiten;
  const kurs = normal.find((e) => e.ausweich);
  const statt = teile.find((e) => e.id === kurs.id);
  assert.equal(statt.titel, kurs.ausweich.titel, 'Ausweichtraining an Stelle des Kurses');
  assert.equal(statt.datum, kurs.datum);
  assert.equal(statt.kurz, kurs.kurz);
  assert.equal('ausweich' in statt, false);
  assert.ok(statt.schritte.some((s) => Array.isArray(s.teile)), 'enthält eine Runde mit Teilen');
  assert.equal(teile.length, normal.length);

  const ohne = testdatenErstellen(HEUTE, 'ohne-schritte').plan.einheiten;
  assert.equal(ohne.length, normal.length);
  assert.ok(ohne.every((e) => !('schritte' in e) && !('warum' in e) && !('quellen' in e) && !('ausweich' in e)));
  assert.ok(ohne.every((e) => e.titel), 'Titel bleiben');

  const nurKurs = testdatenErstellen(HEUTE, 'kurs-ohne-schritte').plan.einheiten.filter((e) => e.datum === kurs.datum);
  assert.equal(nurKurs.length, 1, 'am Kurstag nur der Kurs');
  assert.ok(!('schritte' in nurKurs[0]) && !('warum' in nurKurs[0]) && !('herkunft' in nurKurs[0]));
  assert.deepEqual(nurKurs[0].ausweich, kurs.ausweich, 'Ausweichtraining bleibt');

  assert.equal(testdatenErstellen(HEUTE, 'zu-neu').plan.schema, 2);
  assert.equal(planPruefen(testdatenErstellen(HEUTE, 'zu-neu').plan, HEUTE).zustand, 'zu-neu');
});

test('Spec 005: jede Einheit hat «anzeigen» aus den rohen Schritten, auch das Ausweichtraining', () => {
  const geprueft = planPruefen({
    schema: 1,
    einheiten: [{
      datum: HEUTE,
      titel: 'Erfunden',
      schritte: ['kaputt', { text: 'Erfundene Zeile', dauerMin: 5 }, { text: 'Erfundene Runde', runden: 2, teile: [{ text: 'Teil' }] }],
      ausweich: { titel: 'Erfundener Ersatz', schritte: [{ text: 'Ersatz', distanzM: 400 }] },
    }],
  }, HEUTE);
  const [einheit] = geprueft.einheiten;
  assert.deepEqual(einheit.anzeigen.map((a) => a.art), ['zeile', 'rahmen']);
  assert.equal(einheit.anzeigen.length, einheit.schritte.length, 'gleich viele wie «schritte»');
  assert.equal(einheit.ausweich.anzeigen[0].name, 'Ersatz');
  // Ohne Liste von Schritten: leer, nichts bricht
  assert.deepEqual(planPruefen({ schema: 1, einheiten: [{ datum: HEUTE, schritte: 'kaputt' }] }, HEUTE).einheiten[0].anzeigen, []);
});
