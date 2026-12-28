// Tests der Regeln für einen Schritt (Spec 004, Abschnitt 3). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIS, NBSP } from '../src/format.js';
import {
  GEWICHT_UNBEKANNT, OHNE_BESCHREIBUNG, STARTGEWICHT_SATZ, schrittBestimmen, tempoText,
} from '../src/schritt.js';

// Zum Lesen der Erwartungen: Leerzeichen und Strich wie in der Anzeige
const lesbar = (text) => text.replaceAll(NBSP, ' ').replaceAll(BIS, '–');
const angaben = (schritt) => schrittBestimmen(schritt).angaben.map((a) => lesbar(a.text));
const angabe = (schritt) => {
  const liste = angaben(schritt);
  assert.ok(liste.length <= 1, liste.join(' | '));
  return liste[0] ?? null;
};

test('Kriterium 4: 285 bis 290 s/km ergibt «4:45–4:50/km · 12,4–12,6 km/h»', () => {
  assert.equal(lesbar(tempoText({ vonSek: 285, bisSek: 290 })), '4:45–4:50/km · 12,4–12,6 km/h');
  assert.equal(angabe({ pace: { vonSek: 285, bisSek: 290 } }), '4:45–4:50/km · 12,4–12,6 km/h');
});

test('Pace: geschätzt, einzelner Wert, Rundung, ohne Pace', () => {
  assert.equal(lesbar(tempoText({ vonSek: 285, bisSek: 290, geschaetzt: true })), 'ca. 4:45–4:50/km · 12,4–12,6 km/h');
  assert.equal(lesbar(tempoText({ vonSek: 285 })), '4:45/km · 12,6 km/h');
  assert.equal(lesbar(tempoText({ vonSek: 285, bisSek: 285 })), '4:45/km · 12,6 km/h');
  assert.equal(lesbar(tempoText({ vonSek: 285, geschaetzt: true })), 'ca. 4:45/km · 12,6 km/h (geschätzt)');
  // Pace auf ganze Sekunden, km/h aus dem genauen Wert: 3600 / 285.4 = 12,61
  assert.equal(lesbar(tempoText({ vonSek: 285.4 })), '4:45/km · 12,6 km/h');
  assert.equal(lesbar(tempoText({ vonSek: 300, bisSek: 300.4 })), '5:00/km · 12,0 km/h');
  // Verschiedene Pace, gleiche km/h nach dem Runden: ein km/h-Wert
  assert.equal(lesbar(tempoText({ vonSek: 290, bisSek: 291 })), '4:50–4:51/km · 12,4 km/h');
  assert.equal(angabe({ text: 'Erfunden' }), null, 'ohne Pace keine Angabe');
});

test('Kriterium 6: ungültige Pace fällt weg, nie eine erfundene Zahl', () => {
  for (const pace of [null, 'schnell', {}, { vonSek: 0 }, { vonSek: -5 }, { vonSek: '285' }, { vonSek: 0.3 },
    { vonSek: 290, bisSek: 285 }, { vonSek: 285, bisSek: 'x' }, { vonSek: Number.NaN }, { vonSek: Infinity }]) {
    assert.equal(tempoText(pace), null, JSON.stringify(pace));
  }
});

test('Kriterium 5: unbekanntes Gewicht zeigt den Satz, nie 0 kg', () => {
  for (const kg of [null, undefined, 0, -10, 'schwer', 0.01, Number.NaN]) {
    const schritt = schrittBestimmen({ text: 'Erfundene Übung', gewicht: { kg } });
    assert.deepEqual(schritt.angaben, [{ art: 'gewicht', text: GEWICHT_UNBEKANNT }], String(kg));
    assert.equal(schritt.gewichtUnbekannt, true);
  }
  assert.match(STARTGEWICHT_SATZ, /^Beginne leicht und steigere, bis noch 2 saubere Wiederholungen möglich wären\. Dieses Gewicht ist dein Startwert\.$/);
  assert.equal(schrittBestimmen({ text: 'Ohne Gewicht' }).gewichtUnbekannt, false);
});

test('Gewicht: Anzahl, Stufe, Kommazahl', () => {
  assert.equal(angabe({ gewicht: { kg: 9, stufe: 'Pro' } }), '9 kg · Pro');
  assert.equal(angabe({ gewicht: { kg: 32, anzahl: 2, stufe: 'Pro' } }), '2 × 32 kg · Pro');
  assert.equal(angabe({ gewicht: { kg: 22.5 } }), '22,5 kg');
  assert.equal(angabe({ gewicht: { kg: 20, anzahl: 1, stufe: '  ' } }), '20 kg', 'Anzahl 1 und leere Stufe fallen weg');
  assert.equal(angabe({ gewicht: { kg: 20, anzahl: 'zwei', stufe: 7 } }), '20 kg');
  assert.equal(angabe({ gewicht: 'schwer' }), null, 'kein Gewicht-Objekt: keine Angabe');
});

test('Angaben stehen in der Reihenfolge der Spec', () => {
  const schritt = schrittBestimmen({
    hinweis: 'Erfundener Hinweis',
    pause: { sek: 90, text: 'locker gehen' },
    reserve: { von: 1, bis: 2 },
    anstrengung: { von: 7, bis: 8 },
    puls: { von: 150, bis: 160 },
    steigungProzent: 1.5,
    pace: { vonSek: 285, bisSek: 290 },
    gewicht: { kg: 9, stufe: 'Pro' },
    wiederholungen: { von: 8, bis: 10 },
    distanzM: 400,
    dauerMin: 10,
    runden: 3,
    text: 'Erfundener Schritt',
  });
  assert.deepEqual(schritt.angaben.map((a) => a.art), [
    'runden', 'dauer', 'distanz', 'wiederholungen', 'gewicht', 'tempo', 'steigung', 'puls', 'anstrengung', 'reserve',
    'pause', 'hinweis',
  ]);
  assert.deepEqual(schritt.angaben.map((a) => lesbar(a.text)), [
    '3 Runden', '10 min', '400 m', '8–10 Wiederholungen', '9 kg · Pro', '4:45–4:50/km · 12,4–12,6 km/h',
    '1,5 % Steigung', 'Puls 150–160 bpm', 'Anstrengung 7–8 von 10', '1–2 Wiederholungen in Reserve',
    'Pause 1:30 min, locker gehen', 'Erfundener Hinweis',
  ]);
});

test('Einzahl, gleiche Grenzen und Rundung bei allen Angaben', () => {
  assert.equal(angabe({ runden: 1 }), '1 Runde');
  assert.equal(angabe({ wiederholungen: { von: 1 } }), '1 Wiederholung');
  assert.equal(angabe({ wiederholungen: { von: 1, bis: 1 } }), '1 Wiederholung');
  assert.equal(angabe({ wiederholungen: { von: 8, bis: 8.2 } }), '8 Wiederholungen', 'nach dem Runden gleich');
  assert.equal(angabe({ reserve: { von: 1 } }), '1 Wiederholung in Reserve');
  assert.equal(angabe({ puls: { von: 150, bis: 150 } }), 'Puls 150 bpm');
  assert.equal(angabe({ anstrengung: { von: 9 } }), 'Anstrengung 9 von 10');
  assert.equal(angabe({ dauerSek: 45 }), '45 s');
  assert.equal(angabe({ dauerMin: 1.5 }), '1:30 min');
  assert.equal(angabe({ dauerMin: 3, dauerSek: 20 }), '3 min', 'dauerMin gewinnt');
  assert.equal(angabe({ dauerMin: 'lang', dauerSek: 20 }), '20 s');
  assert.equal(angabe({ distanzM: 1250 }), "1'250 m");
  assert.equal(angabe({ distanzM: 1500 }), '1,5 km');
  assert.equal(angabe({ distanzM: 3000 }), '3 km');
  assert.equal(angabe({ distanzM: 400.4 }), '400 m');
  assert.equal(angabe({ steigungProzent: 1 }), '1 % Steigung');
  assert.equal(angabe({ pause: { sek: 120 } }), 'Pause 2 min');
  assert.equal(angabe({ pause: { sek: 45 } }), 'Pause 45 s');
  assert.equal(angabe({ pause: { text: 'locker gehen' } }), 'Pause: locker gehen');
});

test('Kriterium 6: ungültige Felder fallen einzeln weg, der Rest bleibt', () => {
  const ungueltig = {
    runden: [0, -1, '3', 0.4, Number.NaN],
    dauerMin: [0, -5, 'zehn', 0.001],
    dauerSek: [0, -5, '30', 0.4],
    distanzM: [0, -400, '400', 0.2],
    wiederholungen: [{ von: 10, bis: 8 }, { bis: 8 }, { von: 0 }, { von: 'acht' }, { von: 8, bis: 'zehn' }, 8, null],
    gewicht: ['schwer', 9, null, []],
    pace: [{ vonSek: 0 }, { vonSek: 290, bisSek: 285 }],
    steigungProzent: [0, -1, '1', 0.01],
    puls: [{ von: 160, bis: 150 }, { von: -1 }, { von: '150' }],
    anstrengung: [{ von: 0 }, { von: 11 }, { von: 7, bis: 12 }, { von: 9, bis: 7 }],
    reserve: [{ von: 0 }, { von: 3, bis: 1 }, { von: -1 }],
    pause: [{ sek: 0 }, { sek: -30 }, { sek: '90' }, 'kurz', {}],
    hinweis: ['', '   ', 7, null],
  };
  for (const [feld, werte] of Object.entries(ungueltig)) {
    for (const wert of werte) {
      const schritt = schrittBestimmen({ text: 'Erfundener Schritt', runden: 2, hinweis: 'Rest bleibt', [feld]: wert });
      const arten = schritt.angaben.map((a) => a.art);
      if (feld !== 'runden') assert.ok(arten.includes('runden'), `${feld}: ${JSON.stringify(wert)}`);
      if (feld !== 'hinweis') assert.ok(arten.includes('hinweis'), `${feld}: ${JSON.stringify(wert)}`);
      const erwartet = feld === 'runden' || feld === 'hinweis' ? 1 : 2;
      assert.equal(schritt.angaben.length, erwartet, `${feld}: ${JSON.stringify(wert)} → ${arten}`);
      assert.ok(schritt.angaben.every((a) => !/\b0 /.test(lesbar(a.text))), 'nie eine 0');
    }
  }
});

test('Schritt: Text, Teile nur eine Ebene tief, kaputte Schritte fallen weg', () => {
  assert.equal(schrittBestimmen({ text: '  ' }).text, OHNE_BESCHREIBUNG);
  assert.equal(schrittBestimmen(null), null);
  assert.equal(schrittBestimmen('Laufen'), null);
  const runde = schrittBestimmen({
    text: 'Erfundene Runde',
    runden: 4,
    teile: [
      { text: 'Laufen', distanzM: 1000, teile: [{ text: 'zu tief' }] },
      null,
      { text: 'Erfundene Station', gewicht: { kg: null } },
    ],
  });
  assert.deepEqual(runde.teile.map((t) => t.text), ['Laufen', 'Erfundene Station']);
  assert.deepEqual(runde.teile[0].teile, []);
  assert.equal(runde.gewichtUnbekannt, true, 'unbekanntes Gewicht in einem Teil zählt');
  assert.deepEqual(schrittBestimmen({ text: 'x', teile: 'viele' }).teile, []);
});

test('Umbruch (Kriterium 9): Zahl und Einheit bleiben zusammen, am « · » darf die Zeile brechen', () => {
  const { angaben: liste } = schrittBestimmen({
    runden: 3, dauerMin: 10, distanzM: 3000, wiederholungen: { von: 8, bis: 10 }, gewicht: { kg: 32, anzahl: 2, stufe: 'Pro' },
    pace: { vonSek: 285, bisSek: 290, geschaetzt: true }, steigungProzent: 1, puls: { von: 150, bis: 160 },
    anstrengung: { von: 7, bis: 8 }, reserve: { von: 1, bis: 2 }, pause: { sek: 90 },
  });
  for (const { text } of liste) {
    assert.doesNotMatch(text, /\d [^·]/, `normales Leerzeichen nach einer Zahl: ${text}`);
    assert.doesNotMatch(text, /[^⁠]–|–[^⁠]/, `Bis-Strich ohne Wortverbinder: ${text}`);
    assert.doesNotMatch(text, /ca\. /, `«ca.» ohne geschütztes Leerzeichen: ${text}`);
  }
  assert.ok(liste.find((a) => a.art === 'tempo').text.includes(' · '), 'zwischen Pace und km/h darf es brechen');
});
