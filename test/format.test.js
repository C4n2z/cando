// Tests der gemeinsamen Formate (Leitsatz 11). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BIS, NBSP, minuteSekunde, paceText, zahlKurz, zahlText, zeitText,
} from '../src/format.js';

test('zahlText und zahlKurz: Tausender, Komma, höchstens eine Nachkommastelle', () => {
  assert.equal(zahlText(1250), "1'250");
  assert.equal(zahlText(12.41, 1), '12,4');
  assert.equal(zahlKurz(32), '32');
  assert.equal(zahlKurz(22.5), '22,5');
  assert.equal(zahlKurz(1.04), '1');
});

test('zeitText: unter 60 s in s, volle Minuten in min, sonst m:ss min', () => {
  assert.equal(zeitText(45), `45${NBSP}s`);
  assert.equal(zeitText(59), `59${NBSP}s`);
  assert.equal(zeitText(60), `1${NBSP}min`);
  assert.equal(zeitText(90), `1:30${NBSP}min`);
  assert.equal(zeitText(120), `2${NBSP}min`);
  assert.equal(zeitText(59.6), `1${NBSP}min`, 'erst runden, dann einordnen');
  assert.equal(zeitText(4500), `75${NBSP}min`);
});

test('paceText: ganze Sekunden, «/km»', () => {
  assert.equal(paceText(285), '4:45/km');
  assert.equal(paceText(285.4), '4:45/km');
  assert.equal(paceText(299.6), '5:00/km');
  assert.equal(minuteSekunde(65), '1:05');
});

test('Umbruch: geschütztes Leerzeichen und Wortverbinder', () => {
  assert.equal(NBSP, ' ');
  assert.equal(BIS, '⁠–⁠');
});
