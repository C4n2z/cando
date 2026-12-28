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

/** Knopf eines Tags, zum Beispiel tagIn(dok, '2026-12-31'). */
const tagIn = (dok, iso) => dok.getElementById('woche').children.find((t) => t.getAttribute('data-datum') === iso);

/** Text und Zustand des Kopfbereichs, um Änderungen zu erkennen. */
function kopfZustand(dok) {
  return ['datum', 'ring', 'ring-bogen', 'ring-zahl', 'empfehlung-einleitung', 'empfehlung-titel', 'empfehlung-satz']
    .map((id) => {
      const e = dok.getElementById(id);
      return [id, e.textContent, e.hidden, e.className, JSON.stringify([...e.attribute])];
    });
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

test('Kriterium 1 und 2: sieben Knöpfe, heute ist gewählt und für Vorlesegeräte erkennbar', () => {
  const dok = aufbauen();
  const tage = dok.getElementById('woche').children;
  assert.equal(tage.length, 7);
  for (const t of tage) {
    assert.equal(t.tagName, 'BUTTON');
    assert.equal(t.type, 'button');
  }
  assert.deepEqual(tage.map((t) => t.getAttribute('aria-pressed')), ['false', 'false', 'false', 'true', 'false', 'false', 'false']);
  assert.equal(tagIn(dok, HEUTE).getAttribute('aria-current'), 'date');
  assert.match(tagIn(dok, HEUTE).textContent, /Donnerstag, heute, Locker/);
  assert.equal(tagIn(dok, '2026-12-28').getAttribute('aria-current'), null);
  assert.equal(dok.getElementById('tageszeile').textContent, 'Heute: Lockerer Lauf');
});

test('Kriterium 2 und 3: Tag wählen ändert Woche und Zeile, nicht den Kopfbereich', () => {
  const dok = aufbauen();
  const vorher = kopfZustand(dok);

  tagIn(dok, '2026-12-30').click();
  assert.equal(tagIn(dok, '2026-12-30').getAttribute('aria-pressed'), 'true');
  assert.equal(tagIn(dok, HEUTE).getAttribute('aria-pressed'), 'false');
  assert.equal(dok.getElementById('tageszeile').textContent, 'Mittwoch: HYROX-Kurs, Mobilität');
  assert.deepEqual(kopfZustand(dok), vorher);

  tagIn(dok, '2027-01-02').click();
  assert.match(tagIn(dok, '2027-01-02').textContent, /Ruhe/);
  assert.equal(dok.getElementById('tageszeile').textContent, 'Samstag: Ruhetag');
  assert.deepEqual(kopfZustand(dok), vorher);
});

test('Ohne Plan: kein «Ruhe», Vorlesetext «kein Plan» und ein Satz, was fehlt', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'ohne-plan'));
  for (const t of dok.getElementById('woche').children) {
    assert.doesNotMatch(t.textContent, /Ruhe/);
    assert.match(t.textContent, /kein Plan/);
  }
  assert.match(dok.getElementById('tageszeile').textContent, /^Noch kein Trainingsplan da./);
});

test('Kriterium 8: Werte erscheinen als Text, nie als HTML', () => {
  const boese = '<img src=x onerror=alert(1)>';
  const dok = aufbauen({
    tagesform: { wert: 50, empfehlung: 'Anpassen', begruendung: boese },
    trainings: [{ datum: HEUTE, kurz: '<b>', titel: boese }],
  });
  assert.equal(dok.getElementById('empfehlung-satz').textContent, boese);
  assert.match(tagIn(dok, HEUTE).textContent, /<b>/);
  assert.equal(dok.getElementById('tageszeile').textContent, `Heute: ${boese}`);
});

test('Kriterium 8: kein Code in src/ setzt HTML ein', () => {
  const ordner = new URL('../src/', import.meta.url);
  for (const datei of readdirSync(ordner).filter((d) => d.endsWith('.js'))) {
    const code = readFileSync(new URL(datei, ordner), 'utf8');
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment/, datei);
  }
});
