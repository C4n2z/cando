// Tests zum Laden der Auswertungen (Spec 007, Teil 7-2). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auswertungenLesen } from '../src/auswertungspeicher.js';

/**
 * Nachgebautes claude mit Datenspeicher. Schreibt jeden Aufruf in «aufrufe». Jedes Schreiben wirft.
 * «antwort» ist, was get() auf der Sammlung liefert (oder eine Funktion, die wirft).
 */
function nachbau(antwort) {
  const aufrufe = [];
  const schreiben = Object.fromEntries(['set', 'update', 'delete', 'add'].map((f) => [f, () => {
    aufrufe.push(f);
    throw new Error('nicht schreiben');
  }]));
  const anfrage = (pfad) => ({
    ...schreiben,
    where: (feld, op, wert) => {
      aufrufe.push(`where ${pfad} ${feld} ${op} ${wert}`);
      return anfrage(pfad);
    },
    get: async () => {
      aufrufe.push(`get ${pfad}`);
      return typeof antwort === 'function' ? antwort() : antwort;
    },
  });
  const db = { ...schreiben, collection: (pfad) => anfrage(pfad), doc: () => { throw new Error('kein doc'); } };
  return { claude: { use: async (name) => { aufrufe.push(`use ${name}`); return db; } }, aufrufe };
}

const doc = (id, daten = { erfunden: true }) => ({ id, exists: true, data: () => daten });

test('auswertungenLesen: liest nur «auswertung» ab Montag und behält die Woche', async () => {
  const daten = Object.freeze({ schema: 1, erfunden: true });
  const { claude, aufrufe } = nachbau({
    docs: [
      doc('2026-12-27_erfunden-vorher'),
      doc('2026-12-28_erfunden-lauf', daten),
      doc('2027-01-03_erfunden-sonntag'),
      doc('2027-01-04_erfunden-naechste-woche'),
      { id: '2026-12-29_erfunden-weg', exists: false, data: () => undefined },
      { exists: true, data: () => ({}) },
    ],
    metadata: { fromCache: false },
  });
  const ergebnis = await auswertungenLesen(claude, '2026-12-28');
  assert.deepEqual(ergebnis.zustand, 'da');
  assert.deepEqual(ergebnis.daten.map((e) => e.schluessel), ['auswertung/2026-12-28_erfunden-lauf', 'auswertung/2027-01-03_erfunden-sonntag']);
  assert.equal(ergebnis.daten[0].daten, daten, 'das Dokument wird nicht verändert');
  assert.deepEqual(aufrufe, ['use db', 'where auswertung datum >= 2026-12-28', 'get auswertung']);
});

test('auswertungenLesen: leere Antwort nur aus dem Zwischenspeicher zählt als Fehler', async () => {
  await assert.rejects(auswertungenLesen(nachbau({ docs: [], metadata: { fromCache: true } }).claude, '2026-12-28'));
  // Bestätigt leer: keine Auswertungen, kein Fehler
  assert.deepEqual(await auswertungenLesen(nachbau({ docs: [], metadata: { fromCache: false } }).claude, '2026-12-28'),
    { zustand: 'da', daten: [] });
  // Mit Dokumenten aus dem Zwischenspeicher: gilt
  const mit = await auswertungenLesen(nachbau({ docs: [doc('2026-12-28_erfunden-lauf')], metadata: { fromCache: true } }).claude, '2026-12-28');
  assert.equal(mit.daten.length, 1);
});

test('auswertungenLesen: wirft ohne Datenspeicher, bei Fehlern und ohne gültigen Montag, ohne Inhalte', async () => {
  await assert.rejects(auswertungenLesen(undefined, '2026-12-28'));
  await assert.rejects(auswertungenLesen({ use: async () => null }, '2026-12-28'));
  await assert.rejects(auswertungenLesen(nachbau(() => { throw new Error('erfunden'); }).claude, '2026-12-28'));
  await assert.rejects(auswertungenLesen(nachbau({ metadata: {} }).claude, '2026-12-28'));
  await assert.rejects(auswertungenLesen(nachbau({ docs: [] }).claude, '2026-13-01'));
});

test('Kriterium 7: auswertungspeicher.js schreibt nie (kein set, update, delete oder add im Code)', async () => {
  const { readFileSync } = await import('node:fs');
  const code = readFileSync(new URL('../src/auswertungspeicher.js', import.meta.url), 'utf8')
    .split('\n').filter((zeile) => !zeile.trim().startsWith('//') && !zeile.trim().startsWith('*')).join('\n');
  assert.doesNotMatch(code, /\.(set|update|delete|add|batch)\s*\(/);
  // Spec 007, 7-5: «karten» nur als ganze Sammlung lesen, nie ein einzelnes Dokument (auch kein doc().set)
  assert.match(code, /db\.collection\(KARTEN\)\.get\(\)/);
  assert.doesNotMatch(code, /\.doc\s*\(/);
});
