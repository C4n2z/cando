// Tests der Regeln für einen Schritt (Spec 004, Abschnitt 3). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIS, NBSP } from '../src/format.js';
import {
  GEWICHT_UNBEKANNT, HAUPT_ARTEN, OHNE_BESCHREIBUNG, STARTGEWICHT_SATZ, angabenTeilen, schrittBestimmen,
  startgewichtSatz, tempoText, tempoZeilen,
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

test('startgewichtSatz: oberer Wert der Reserve, Einzahl bei 1, sonst 2', () => {
  const mit = (menge) => `Beginne leicht und steigere, bis noch ${menge}. Dieses Gewicht ist dein Startwert.`;
  assert.equal(startgewichtSatz(4), mit('4 saubere Wiederholungen möglich wären'));
  assert.equal(startgewichtSatz(3), mit('3 saubere Wiederholungen möglich wären'));
  assert.equal(startgewichtSatz(1), mit('1 saubere Wiederholung möglich wäre'));
  assert.equal(startgewichtSatz(2), STARTGEWICHT_SATZ);
  // Nie «noch 0», «noch 2,5» oder «noch NaN»
  for (const x of [null, undefined, 0, -1, 2.5, Number.NaN, Infinity, '4', {}]) {
    assert.equal(startgewichtSatz(x), STARTGEWICHT_SATZ, String(x));
  }
});

test('Reserve für den Startgewicht-Satz: oberer Wert, Teil vor Schritt, ungültig ergibt null', () => {
  const unbekannt = { gewicht: { kg: null } };
  const reserve = (schritt) => schrittBestimmen(schritt).startgewichtReserve;
  assert.equal(reserve({ ...unbekannt, reserve: { von: 1, bis: 2 } }), 2);
  assert.equal(reserve({ ...unbekannt, reserve: { von: 3, bis: 4 } }), 4);
  assert.equal(reserve({ ...unbekannt, reserve: { von: 1 } }), 1);
  assert.equal(reserve({ ...unbekannt, reserve: { von: 3 } }), 3);
  assert.equal(reserve(unbekannt), null);
  for (const ungueltig of [{ von: 3, bis: 1 }, { von: 0 }, { von: 'viel' }, 'viel']) {
    assert.equal(reserve({ ...unbekannt, reserve: ungueltig }), null, JSON.stringify(ungueltig));
  }
  // Gewicht fehlt nur in einem Teil: zuerst dessen Reserve, sonst die des Schritts
  assert.equal(reserve({ runden: 3, teile: [{ ...unbekannt, reserve: { von: 3, bis: 4 } }] }), 4);
  assert.equal(reserve({ runden: 3, reserve: { von: 3, bis: 4 }, teile: [{ ...unbekannt }] }), 4);
  assert.equal(reserve({ runden: 3, reserve: { von: 1, bis: 2 }, teile: [{ text: 'bekannt', gewicht: { kg: 9 } }, { ...unbekannt, reserve: { von: 3, bis: 4 } }] }), 4);
  // Gewicht fehlt beim Schritt und in einem Teil: zuerst die eigene Reserve, sonst die des Teils
  const tief = { ...unbekannt, reserve: { von: 3, bis: 4 } };
  assert.equal(reserve({ ...unbekannt, reserve: { von: 1, bis: 2 }, runden: 3, teile: [tief] }), 2, 'der Schritt gewinnt');
  assert.equal(reserve({ ...unbekannt, runden: 3, teile: [tief] }), 4, 'ohne eigene Reserve die des Teils');
  assert.equal(reserve({ ...unbekannt, runden: 3, teile: [{ ...unbekannt }] }), null);
  assert.equal(schrittBestimmen({ reserve: { von: 3, bis: 4 } }).reserveOben, 4);
});

test('Gewicht: Anzahl, Stufe, Kommazahl', () => {
  assert.equal(angabe({ gewicht: { kg: 9, stufe: 'Pro' } }), '9 kg · Pro');
  // Anzahl 2 heisst «pro Hand» (Entscheid von Can, weicht von Spec 004 ab), ab 3 bleibt «×»
  assert.equal(angabe({ gewicht: { kg: 32, anzahl: 2, stufe: 'Pro' } }), '32 kg pro Hand · Pro');
  assert.equal(angabe({ gewicht: { kg: 16, anzahl: 2 } }), '16 kg pro Hand');
  assert.equal(angabe({ gewicht: { kg: 32, anzahl: 2.2 } }), '32 kg pro Hand', 'nach dem Runden 2');
  assert.equal(angabe({ gewicht: { kg: 32, anzahl: 3, stufe: 'Pro' } }), '3 × 32 kg · Pro');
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
    'runden', 'distanz', 'wiederholungen', 'gewicht', 'tempo', 'steigung', 'puls', 'anstrengung', 'reserve',
    'pause', 'hinweis',
  ]);
  assert.deepEqual(schritt.angaben.map((a) => lesbar(a.text)), [
    '3 × 10 min', 'je 400 m', 'je 8–10 Wiederholungen', '9 kg · Pro', '4:45–4:50/km · 12,4–12,6 km/h',
    '1,5 % Steigung', 'Puls 150–160 bpm', 'Anstrengung 7–8 von 10', '1–2 Wiederholungen in Reserve',
    'Pause 1:30 min, locker gehen', 'Erfundener Hinweis',
  ]);
});

test('Runden: mit der ersten Menge zusammengezogen, sonst allein', () => {
  const texte = (schritt) => schrittBestimmen({ text: 'Erfundener Schritt', ...schritt }).angaben.map((a) => lesbar(a.text));
  // Ohne Teile: Runden und erste Menge in einer Angabe
  assert.deepEqual(texte({ runden: 3, dauerMin: 9 }), ['3 × 9 min']);
  assert.deepEqual(texte({ runden: 2, distanzM: 40 }), ['2 × 40 m']);
  assert.deepEqual(texte({ runden: 3, distanzM: 3000 }), ['3 × 3 km']);
  assert.deepEqual(texte({ runden: 4, wiederholungen: { von: 15 } }), ['4 × 15 Wiederholungen']);
  assert.deepEqual(texte({ runden: 4, wiederholungen: { von: 8, bis: 10 } }), ['4 × 8–10 Wiederholungen']);
  assert.equal(schrittBestimmen({ runden: 3, dauerMin: 9 }).angaben[0].art, 'runden');
  // Weitere Mengen gelten pro Runde
  assert.deepEqual(texte({ runden: 3, dauerMin: 9, distanzM: 2000 }), ['3 × 9 min', 'je 2 km']);
  // Ungültige Dauer: die Distanz rückt nach
  assert.deepEqual(texte({ runden: 3, dauerMin: 0, distanzM: 400 }), ['3 × 400 m']);
  // Gewicht bleibt eine eigene Angabe
  assert.deepEqual(texte({ runden: 4, distanzM: 40, gewicht: { kg: 32, anzahl: 2, stufe: 'Pro' } }),
    ['4 × 40 m', '32 kg pro Hand · Pro']);
  // Mit Teilen: Runden allein, eine Menge des Schritts gilt pro Runde
  assert.deepEqual(texte({ runden: 6, teile: [{ text: 'Laufen', distanzM: 1000 }] }), ['6 Runden']);
  assert.deepEqual(texte({ runden: 6, dauerMin: 20, teile: [{ text: 'Laufen' }] }), ['6 Runden', 'je 20 min']);
  // Kaputte Teile zählen nicht als Teile
  assert.deepEqual(texte({ runden: 6, dauerMin: 20, teile: [null, 'kaputt'] }), ['6 × 20 min']);
  // Ohne Dauer, Distanz und Wiederholungen
  assert.deepEqual(texte({ runden: 3, pause: { sek: 60 } }), ['3 Runden', 'Pause 1 min']);
  assert.deepEqual(texte({ runden: 1 }), ['1 Runde']);
  // Eine Runde: kein «1 ×» und kein «je»
  assert.deepEqual(texte({ runden: 1, dauerMin: 9, distanzM: 2000 }), ['9 min', '2 km']);
  assert.deepEqual(texte({ runden: 1, dauerMin: 20, teile: [{ text: 'Laufen' }] }), ['1 Runde', '20 min']);
  // Ungültige Runden: nur die Menge, nichts erfunden
  for (const runden of [0, -2, '3', 0.4]) {
    assert.deepEqual(texte({ runden, dauerMin: 9 }), ['9 min'], String(runden));
  }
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

test('angabenTeilen: Mengen, Gewicht und Laufband gross, der Rest ruhig, Reihenfolge bleibt', () => {
  const { angaben } = schrittBestimmen({
    text: 'Erfundener Schritt', runden: 3, dauerMin: 9, distanzM: 2000, gewicht: { kg: 9 }, pace: { vonSek: 285, bisSek: 290 },
    steigungProzent: 1, puls: { von: 150, bis: 160 }, anstrengung: { von: 7 }, reserve: { von: 2 }, pause: { sek: 60 },
    hinweis: 'Erfundener Hinweis',
  });
  const { haupt, rest } = angabenTeilen(angaben);
  assert.deepEqual(haupt.map((a) => a.art), ['runden', 'distanz', 'gewicht', 'tempo', 'steigung']);
  assert.deepEqual(rest.map((a) => a.art), ['puls', 'anstrengung', 'reserve', 'pause', 'hinweis']);
  assert.deepEqual(haupt.map((a) => lesbar(a.text)), ['3 × 9 min', 'je 2 km', '9 kg', '4:45–4:50/km · 12,4–12,6 km/h', '1 % Steigung']);
  assert.deepEqual(HAUPT_ARTEN, ['runden', 'dauer', 'distanz', 'wiederholungen', 'gewicht', 'tempo', 'steigung']);
  for (const leer of [undefined, null, 'x']) assert.deepEqual(angabenTeilen(leer), { haupt: [], rest: [] });
});

test('tempoZeilen: Pace und km/h als zwei Zeilen ohne «·», geschätzt mit «ca.» auf beiden', () => {
  const zeilen = (pace) => tempoZeilen(pace)?.map(lesbar) ?? null;
  assert.deepEqual(zeilen({ vonSek: 285, bisSek: 290 }), ['4:45–4:50/km', '12,4–12,6 km/h']);
  assert.deepEqual(zeilen({ vonSek: 300, bisSek: 315, geschaetzt: true }), ['ca. 5:00–5:15/km', 'ca. 11,4–12,0 km/h']);
  assert.deepEqual(zeilen({ vonSek: 285, geschaetzt: true }), ['ca. 4:45/km', 'ca. 12,6 km/h (geschätzt)']);
  assert.deepEqual(zeilen({ vonSek: 285, bisSek: 290, geschaetzt: false }), ['4:45–4:50/km', '12,4–12,6 km/h'], 'ohne Schätzung kein «ca.»');
  for (const ungueltig of [null, {}, { vonSek: 0 }, { vonSek: 290, bisSek: 285 }, { vonSek: 'schnell' }]) {
    assert.equal(tempoZeilen(ungueltig), null);
  }
  // Die Angabe trägt beides: den Text für Kriterium 4 und die Zeilen für die Anzeige
  const [tempo] = schrittBestimmen({ text: 'Erfunden', pace: { vonSek: 285, bisSek: 290 } }).angaben;
  assert.equal(lesbar(tempo.text), '4:45–4:50/km · 12,4–12,6 km/h');
  assert.deepEqual(tempo.zeilen.map(lesbar), ['4:45–4:50/km', '12,4–12,6 km/h']);
  assert.ok(tempo.zeilen.every((z) => !z.includes('·')));
});
