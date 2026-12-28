// Tests der Anzeige mit der DOM-Nachbildung aus test/hilfen/mini-dom.js.
// Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { startseiteAufbauen } from '../src/startseite.js';
import { testdatenErstellen } from '../src/testdaten.js';
import { dokumentErstellen, kennungenAus } from './hilfen/mini-dom.js';

const geruest = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const HEUTE = '2026-12-31';

function aufbauen(daten = testdatenErstellen(HEUTE)) {
  const dok = dokumentErstellen(kennungenAus(geruest));
  startseiteAufbauen(dok, daten, HEUTE);
  return dok;
}

test('Kopfbereich zeigt Datum, Ring und Empfehlung aus den Testdaten', () => {
  const dok = aufbauen();
  assert.equal(dok.getElementById('datum').textContent, 'Donnerstag, 31. Dezember');
  assert.equal(dok.getElementById('ring').getAttribute('aria-label'), 'Tagesform 78 von 100');
  assert.equal(dok.getElementById('ring').classList.contains('ring--leer'), false);
  assert.equal(dok.getElementById('ring-bogen').getAttribute('stroke-dashoffset'), '22');
  assert.equal(dok.getElementById('ring-zahl').textContent, '78');
  assert.equal(dok.getElementById('empfehlung-einleitung').textContent, 'Heute kannst du');
  assert.equal(dok.getElementById('empfehlung-einleitung').hidden, false);
  assert.equal(dok.getElementById('empfehlung-titel').textContent, 'Durchziehen');
  assert.equal(dok.getElementById('empfehlung-satz').textContent, 'Du bist gut erholt und die Beine sind frisch.');
});

test('Ohne Tagesform: kein Bogen, keine Zahl, keine Empfehlung', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'ohne-tagesform'));
  assert.ok(dok.getElementById('ring').classList.contains('ring--leer'));
  assert.equal(dok.getElementById('ring-bogen').getAttribute('stroke-dashoffset'), '100');
  assert.equal(dok.getElementById('ring-zahl').textContent, 'Keine Daten');
  assert.equal(dok.getElementById('ring').getAttribute('aria-label'), 'Tagesform: keine Daten');
  assert.equal(dok.getElementById('empfehlung-einleitung').hidden, true);
  assert.equal(dok.getElementById('empfehlung-titel').textContent, 'Noch keine Tagesform');
  assert.match(dok.getElementById('empfehlung-satz').textContent, /sobald Schlaf- und Erholungsdaten da sind/);
});

test('Wert ohne gültige Empfehlung: Zahl im Ring, aber «Keine Empfehlung»', () => {
  const dok = aufbauen({ tagesform: { wert: 61, empfehlung: 'Erfunden', begruendung: 'Erfundener Satz.' } });
  assert.equal(dok.getElementById('ring-zahl').textContent, '61');
  assert.equal(dok.getElementById('empfehlung-einleitung').hidden, true);
  assert.equal(dok.getElementById('empfehlung-titel').textContent, 'Keine Empfehlung');
  assert.equal(dok.getElementById('empfehlung-satz').textContent, 'Dafür fehlen heute Angaben. Trainiere nach Gefühl.');
});

test('Ganz ohne Daten: die Seite baut sich trotzdem auf', () => {
  const dok = aufbauen(null);
  assert.equal(dok.getElementById('datum').textContent, 'Donnerstag, 31. Dezember');
  assert.equal(dok.getElementById('empfehlung-titel').textContent, 'Noch keine Tagesform');
});

test('Kriterium 8: Werte erscheinen als Text, nie als HTML', () => {
  const boese = '<img src=x onerror=alert(1)>';
  const dok = aufbauen({ tagesform: { wert: 50, empfehlung: 'Anpassen', begruendung: boese } });
  assert.equal(dok.getElementById('empfehlung-satz').textContent, boese);
});

test('Kriterium 8: kein Code in src/ setzt HTML ein', () => {
  const ordner = new URL('../src/', import.meta.url);
  for (const datei of readdirSync(ordner).filter((d) => d.endsWith('.js'))) {
    const code = readFileSync(new URL(datei, ordner), 'utf8');
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment/, datei);
  }
});
