// Tests zur Zuordnung Training ↔ Einheit (Spec 008, Teil 8-1). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  heuteOderGesternOffen, offeneEinheiten, verwendeteIds, zuordnen,
} from '../src/zuordnung.js';

const HEUTE = '2026-12-31';
const plan = (einheiten) => ({ schema: 1, einheiten });
const e = (datum, id, art, dauerMin = 45) => ({ datum, id, art, titel: `Erfunden ${id}`, dauerMin });
const da = (daten = []) => ({ zustand: 'da', daten });
const training = (id, datum, art, dauerSek, start = 0) => ({ id, datum, art, dauerSek, start });

test('offeneEinheiten: nur bis heute, nicht Ruhe, gültige und eindeutige id, ohne Dokument', () => {
  const offen = offeneEinheiten({
    plan: plan([
      e('2026-12-28', 'erfunden-schon', 'lauf'),
      e('2026-12-29', 'erfunden-kraft', 'kraft'),
      e('2026-12-29', 'erfunden-doppelt', 'lauf'),
      e('2026-12-29', 'erfunden-doppelt', 'lauf'),
      e('2026-12-30', 'Erfunden Falsch', 'lauf'),
      e('2026-12-30', 'erfunden-ruhe', 'ruhe'),
      e('2026-12-30', 'erfunden-unlesbar', 'kurs'),
      e(HEUTE, 'erfunden-heute', 'lauf'),
      e('2027-01-01', 'erfunden-morgen', 'lauf'),
      e('2026-12-21', 'erfunden-letzte-woche', 'lauf'),
      { datum: HEUTE, id: 'erfunden-ohne-art', titel: 'x' },
    ]),
    heuteIso: HEUTE,
    auswertungen: da([
      { schluessel: 'auswertung/2026-12-28_erfunden-schon', daten: { schema: 1 } },
      // Auch ein unlesbares Dokument belegt den Schlüssel: nie überschreiben
      { schluessel: 'auswertung/2026-12-30_erfunden-unlesbar', daten: 'kaputt' },
    ]),
  });
  assert.deepEqual(offen.map((o) => o.schluessel), [
    'auswertung/2026-12-29_erfunden-kraft',
    'auswertung/2026-12-31_erfunden-heute',
  ]);
  assert.equal(offen[0].einheit.titel, 'Erfunden erfunden-kraft', 'die Einheit roh aus dem Plan');
});

test('Kriterium 4: ohne sicher geladene Auswertungen gibt es nichts zu holen', () => {
  const p = plan([e(HEUTE, 'erfunden-heute', 'lauf')]);
  // «da» ohne Liste zählt auch nicht als sicher geladen: Dann ist unbekannt, was schon da ist
  for (const auswertungen of [{ zustand: 'laden' }, { zustand: 'fehler' }, undefined, { zustand: 'da' }]) {
    assert.equal(offeneEinheiten({ plan: p, heuteIso: HEUTE, auswertungen }).length, 0);
  }
  assert.equal(offeneEinheiten({ plan: p, heuteIso: HEUTE, auswertungen: da() }).length, 1);
  // Selbst geschriebene Dokumente zählen auch
  const eigene = new Map([['auswertung/2026-12-31_erfunden-heute', { schema: 1 }]]);
  assert.equal(offeneEinheiten({ plan: p, heuteIso: HEUTE, auswertungen: da(), eigene }).length, 0);
  // Zu neuer Plan: nichts
  assert.equal(offeneEinheiten({ plan: { ...p, schema: 2 }, heuteIso: HEUTE, auswertungen: da() }).length, 0);
});

test('verwendeteIds: quelleId aus geladenen und eigenen Dokumenten', () => {
  const ids = verwendeteIds(
    da([{ schluessel: 'auswertung/a', daten: { quelleId: '111' } }, { schluessel: 'auswertung/b', daten: { schema: 1 } }]),
    new Map([['auswertung/c', { quelleId: '222' }]]),
  );
  assert.deepEqual([...ids].sort(), ['111', '222']);
  assert.equal(verwendeteIds({ zustand: 'fehler' }).size, 0);
});

test('heuteOderGesternOffen: nur heute und gestern zählen', () => {
  assert.equal(heuteOderGesternOffen([{ datum: '2026-12-30' }], HEUTE), true);
  assert.equal(heuteOderGesternOffen([{ datum: HEUTE }], HEUTE), true);
  assert.equal(heuteOderGesternOffen([{ datum: '2026-12-29' }], HEUTE), false);
  assert.equal(heuteOderGesternOffen([], HEUTE), false);
});

/** Offene Einheiten aus einem Plan mit diesen Einheiten. */
const offeneAus = (einheiten) => offeneEinheiten({ plan: plan(einheiten), heuteIso: HEUTE, auswertungen: da() });

test('Kriterium 1: ein Lauf von heute gehört zur Laufeinheit von heute', () => {
  const paare = zuordnen([training('1', HEUTE, 'lauf', 2700)], offeneAus([e(HEUTE, 'erfunden-lauf', 'lauf')]));
  assert.equal(paare.length, 1);
  assert.equal(paare[0].einheit.id, 'erfunden-lauf');
});

test('Kriterium 2: ein Krafttraining an einem Tag mit nur einem Lauf wird nie zugeordnet', () => {
  const einheiten = offeneAus([e(HEUTE, 'erfunden-lauf', 'lauf')]);
  assert.deepEqual(zuordnen([training('1', HEUTE, 'kraft', 2700)], einheiten), []);
  // Auch nie an einen anderen Tag und nie «anderes» oder unter 5 Minuten
  assert.deepEqual(zuordnen([training('2', '2026-12-30', 'lauf', 2700)], einheiten), []);
  assert.deepEqual(zuordnen([training('3', HEUTE, 'anderes', 2700)], einheiten), []);
  assert.deepEqual(zuordnen([training('4', HEUTE, 'lauf', 299)], einheiten), []);
  assert.equal(zuordnen([training('5', HEUTE, 'lauf', 300)], einheiten).length, 1);
});

test('Kriterium 3: zwei Läufe und zwei Einheiten am selben Tag nach der Dauer', () => {
  const einheiten = offeneAus([e(HEUTE, 'erfunden-lang', 'lauf', 90), e(HEUTE, 'erfunden-kurz', 'lauf', 30)]);
  // Der kurze Lauf startet zuerst, der lange danach
  const kurz = training('10', HEUTE, 'lauf', 1900, 100);
  const lang = training('20', HEUTE, 'lauf', 5300, 200);
  for (const reihe of [[kurz, lang], [lang, kurz]]) {
    const paare = zuordnen(reihe, einheiten);
    const nach = Object.fromEntries(paare.map((p) => [p.training.id, p.einheit.id]));
    assert.deepEqual(nach, { 10: 'erfunden-kurz', 20: 'erfunden-lang' });
  }
});

test('Zuordnung ohne dauerMin: immer gleich, früheres Training zur ersten Einheit im Plan', () => {
  const einheiten = offeneAus([
    { datum: HEUTE, id: 'erfunden-erste', art: 'lauf' },
    { datum: HEUTE, id: 'erfunden-zweite', art: 'lauf' },
  ]);
  const frueh = training('1', HEUTE, 'lauf', 2000, 100);
  const spaet = training('2', HEUTE, 'lauf', 3000, 900);
  for (const reihe of [[frueh, spaet], [spaet, frueh]]) {
    const nach = Object.fromEntries(zuordnen(reihe, einheiten).map((p) => [p.training.id, p.einheit.id]));
    assert.deepEqual(nach, { 1: 'erfunden-erste', 2: 'erfunden-zweite' });
  }
  // Bekannter Unterschied geht vor unbekanntem
  const gemischt = offeneAus([{ datum: HEUTE, id: 'erfunden-ohne', art: 'lauf' }, e(HEUTE, 'erfunden-mit', 'lauf', 50)]);
  assert.equal(zuordnen([frueh], gemischt)[0].einheit.id, 'erfunden-mit');
});

test('Zuordnung: jede Einheit und jedes Training höchstens einmal', () => {
  const einheiten = offeneAus([e(HEUTE, 'erfunden-lauf', 'lauf')]);
  const paare = zuordnen([training('1', HEUTE, 'lauf', 2700, 1), training('2', HEUTE, 'lauf', 2600, 2)], einheiten);
  assert.equal(paare.length, 1);
  assert.equal(paare[0].training.id, '1', 'der mit dem kleineren Unterschied');
});
