// Tests der Karte auf der Seite und des Ladens von «karten» (Spec 007, Teil 7-5). Alles erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { kartenLesen } from '../src/auswertungspeicher.js';
import { kopfOhneLiveDaten } from '../src/kopf.js';
import { startseiteErstellen } from '../src/startseite.js';
import { ERFUNDENE_KARTE, testdatenErstellen } from '../src/testdaten.js';
import { serverErstellen, testbildLesen } from '../scripts/server.js';
import { dokumentErstellen, kennungenAus } from './hilfen/mini-dom.js';

const geruest = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const HEUTE = '2026-12-31';
const MONTAG = '2026-12-28';
const KARTEN = [{ schluessel: 'karten/erfunden-atlantik', daten: ERFUNDENE_KARTE }];
const warten = () => new Promise((fertig) => setTimeout(fertig, 0));

/** Seite mit den erfundenen Auswertungen; «kartenHolen» zählt die Aufrufe. */
function aufbauen({ fall = 'auswertung', antwort = async () => KARTEN } = {}) {
  const dok = dokumentErstellen(kennungenAus(geruest));
  const aufrufe = [];
  const kartenHolen = () => {
    aufrufe.push('karten');
    return antwort();
  };
  const daten = testdatenErstellen(HEUTE, fall);
  const seite = startseiteErstellen(dok, HEUTE, kopfOhneLiveDaten(), { kartenHolen });
  seite.auswertungenSetzen({ zustand: 'da', daten: daten.auswertungen });
  seite.planSetzen({ zustand: 'da', daten: daten.plan });
  dok.getElementById('woche').children.find((t) => t.getAttribute('data-datum') === MONTAG).click();
  return { dok, aufrufe };
}

const alle = (dok, klasse) => dok.getElementById('training').finden((e) => e.classList.contains(klasse));
const aufklappen = (dok) => alle(dok, 'auswertung-knopf')[0].click();
const tags = (dok, name) => alle(dok, 'karte')[0].finden((e) => e.tagName === name);

test('«karten» wird erst gelesen, wenn eine Auswertung mit Strecke aufgeht, und nur einmal', async () => {
  const { dok, aufrufe } = aufbauen();
  await warten();
  assert.deepEqual(aufrufe, [], 'zugeklappt nichts');
  aufklappen(dok);
  await warten();
  assert.deepEqual(aufrufe, ['karten']);
  aufklappen(dok);
  aufklappen(dok);
  await warten();
  assert.deepEqual(aufrufe, ['karten'], 'gemerkt');
});

test('Karte: Bild aus kartenbilder/, Linie mit Rand, Start, «Start und Ziel» und Quelle als Text', async () => {
  const { dok } = aufbauen();
  aufklappen(dok);
  // Bis die Kartenbilder da sind: die Linie allein auf ruhiger Fläche, ohne Quelle
  assert.equal(tags(dok, 'IMAGE').length, 0);
  assert.equal(alle(dok, 'karte-quelle').length, 0);
  await warten();
  const [bild] = tags(dok, 'IMAGE');
  assert.equal(bild.getAttribute('href'), 'kartenbilder/erfunden-atlantik.png');
  assert.equal(tags(dok, 'POLYLINE').length, 2, 'weisser Rand und rote Linie');
  assert.equal(tags(dok, 'CIRCLE').length, 1, 'Start');
  const svg = tags(dok, 'SVG')[0];
  assert.equal(svg.getAttribute('role'), 'img');
  assert.equal(svg.getAttribute('aria-label'), 'Karte der Strecke, 12,4 km. Start und Ziel am selben Ort.');
  assert.equal(alle(dok, 'karte-start-text')[0].textContent, '○Start und Ziel');
  assert.equal(alle(dok, 'karte-kreis')[0].getAttribute('aria-hidden'), 'true');
  assert.equal(alle(dok, 'karte-quelle')[0].textContent, '© Erfundene Karte');
  // Nie eine Adresse: alle Attribute ohne «:»-Schema
  for (const e of alle(dok, 'karte')[0].finden(() => true)) {
    for (const wert of e.attribute.values()) assert.doesNotMatch(wert, /^[a-z]+:/i);
  }
});

test('Bild lädt nicht: Bild und Quelle fallen weg, die Linie bleibt', async () => {
  const { dok } = aufbauen();
  aufklappen(dok);
  await warten();
  tags(dok, 'IMAGE')[0].ausloesen('error');
  assert.equal(tags(dok, 'IMAGE').length, 0);
  assert.equal(tags(dok, 'POLYLINE').length, 2);
  assert.equal(alle(dok, 'karte-quelle').length, 0);
  assert.equal(alle(dok, 'karte-start-text').length, 1);
});

test('Kriterium 6: ein Punkt ausserhalb des Gebiets: Linie ohne Bild und ohne Quelle', async () => {
  const { dok } = aufbauen({ fall: 'auswertung-ohne-bild' });
  aufklappen(dok);
  await warten();
  assert.equal(tags(dok, 'IMAGE').length, 0);
  assert.equal(tags(dok, 'POLYLINE').length, 2);
  assert.equal(alle(dok, 'karte-quelle').length, 0);
});

test('Lassen sich die Kartenbilder nicht laden: Linie allein, beim nächsten Aufklappen nochmals, nie in einer Schleife', async () => {
  let versuche = 0;
  const { dok, aufrufe } = aufbauen({
    antwort: async () => {
      versuche += 1;
      if (versuche === 1) throw new Error('erfunden');
      return KARTEN;
    },
  });
  aufklappen(dok);
  await warten();
  assert.equal(tags(dok, 'IMAGE').length, 0);
  assert.equal(alle(dok, 'auswertung-fehler').length, 0, 'kein Hinweis, die Linie genügt');
  await warten();
  assert.deepEqual(aufrufe, ['karten'], 'nicht von selbst nochmals');
  aufklappen(dok);
  aufklappen(dok);
  await warten();
  assert.deepEqual(aufrufe, ['karten', 'karten']);
  assert.equal(tags(dok, 'IMAGE').length, 1);
});

test('Kraft ohne Strecke: keine Karte, und «karten» wird nicht gelesen', async () => {
  const { dok, aufrufe } = aufbauen();
  dok.getElementById('woche').children.find((t) => t.getAttribute('data-datum') === '2026-12-29').click();
  aufklappen(dok);
  await warten();
  assert.equal(alle(dok, 'karte').length, 0);
  assert.deepEqual(aufrufe, []);
});

test('Kriterium 7: kartenLesen liest nur die Sammlung «karten», schreibt nie, leer aus dem Zwischenspeicher ist ein Fehler', async () => {
  const aufrufe = [];
  const schreiben = Object.fromEntries(['set', 'update', 'delete', 'add'].map((f) => [f, () => {
    aufrufe.push(f);
    throw new Error('nicht schreiben');
  }]));
  const mit = (antwort) => ({
    use: async (name) => {
      aufrufe.push(`use ${name}`);
      return {
        ...schreiben,
        collection: (pfad) => ({ ...schreiben, get: async () => { aufrufe.push(`get ${pfad}`); return antwort; } }),
      };
    },
  });
  const daten = Object.freeze({ schema: 1 });
  const ergebnis = await kartenLesen(mit({
    docs: [{ id: 'erfunden-a', exists: true, data: () => daten }, { id: 'erfunden-weg', exists: false, data: () => undefined }],
    metadata: { fromCache: false },
  }));
  assert.deepEqual(ergebnis, [{ schluessel: 'karten/erfunden-a', daten }]);
  assert.equal(ergebnis[0].daten, daten, 'unverändert');
  assert.deepEqual(aufrufe, ['use db', 'get karten']);
  await assert.rejects(kartenLesen(mit({ docs: [], metadata: { fromCache: true } })));
  await assert.rejects(kartenLesen(undefined));
  await assert.rejects(kartenLesen({ use: async () => null }));
});

test('npm start: liefert nur erfundene Kartenbilder aus testdaten/kartenbilder/, sonst 404', async () => {
  assert.ok(testbildLesen('erfunden-atlantik.png').subarray(1, 4).equals(Buffer.from('PNG')));
  const server = serverErstellen('<!DOCTYPE html>');
  await new Promise((fertig) => server.listen(0, '127.0.0.1', fertig));
  try {
    const basis = `http://127.0.0.1:${server.address().port}`;
    const bild = await fetch(`${basis}/kartenbilder/erfunden-atlantik.png`);
    assert.equal(bild.status, 200);
    assert.equal(bild.headers.get('content-type'), 'image/png');
    await bild.arrayBuffer();
    for (const pfad of ['/kartenbilder/fehlt.png', '/kartenbilder/../package.json', '/kartenbilder/Gross.png', '/kartenbilder/x.svg',
      '/testdaten/kartenbilder/erfunden-atlantik.png', '/kartenbilder/%2e%2e%2fpackage.json']) {
      const antwort = await fetch(`${basis}${pfad}`);
      await antwort.arrayBuffer();
      assert.equal(antwort.status, 404, pfad);
    }
  } finally {
    await new Promise((fertig) => server.close(fertig));
  }
});
