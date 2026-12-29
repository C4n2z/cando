// Tests der Regeln für Zeilen und Rahmen (Spec 005, Abschnitte 1 und 2). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIS, NBSP } from '../src/format.js';
import { GEWICHT_UNBEKANNT, OHNE_BESCHREIBUNG, startgewichtSatz } from '../src/schritt.js';
import {
  FRAGEZEICHEN_SATZ, WDH, gewichtBreiteBestimmen, gewichtHinweisBestimmen, rahmenBestimmen, schrittAnzeigeBestimmen, zeileBestimmen,
} from '../src/zeile.js';

// Zum Lesen der Erwartungen: Leerzeichen und Strich wie in der Anzeige
const lesbar = (text) => (typeof text === 'string' ? text.replaceAll(NBSP, ' ').replaceAll(BIS, '–') : text);
const ruhig = (schritt) => zeileBestimmen(schritt).ruhig.map(lesbar);

test('Kriterium 3: 285 bis 290 s/km ergibt «12,4–12,6 km/h» und darunter «4:45–4:50/km»', () => {
  const { tempo } = zeileBestimmen({ text: 'Erfundener Lauf', pace: { vonSek: 285, bisSek: 290 } });
  assert.equal(lesbar(tempo.kmh), '12,4–12,6 km/h');
  assert.equal(lesbar(tempo.darunter), '4:45–4:50/km');
});

test('Tempo: Steigung hinter der Pace, «ca.» vor beiden, ohne Pace kein Tempo', () => {
  const mit = zeileBestimmen({ pace: { vonSek: 300, bisSek: 315, geschaetzt: true }, steigungProzent: 1 });
  assert.equal(lesbar(mit.tempo.kmh), 'ca. 11,4–12,0 km/h');
  assert.equal(lesbar(mit.tempo.darunter), 'ca. 5:00–5:15/km · 1 % Steigung');
  assert.deepEqual(mit.ruhig, [], 'die Steigung steht nicht doppelt');
  const ohne = zeileBestimmen({ text: 'Erfunden', pace: { vonSek: 0 }, steigungProzent: 2 });
  assert.equal(ohne.tempo, null);
  assert.deepEqual(ohne.ruhig.map(lesbar), ['2 % Steigung'], 'Steigung ohne Pace steht ruhig');
});

test('Kriterium 5: unbekanntes Gewicht zeigt «?», nie 0 und nie eine erfundene Zahl', () => {
  for (const kg of [null, undefined, 0, -10, 'schwer', 0.01, Number.NaN, Infinity]) {
    const { gewicht, gewichtUnbekannt } = zeileBestimmen({ text: 'Erfundene Übung', gewicht: { kg } });
    assert.equal(gewicht.gross, '?', String(kg));
    assert.equal(gewicht.klein, null);
    assert.equal(gewicht.vorlesen, GEWICHT_UNBEKANNT);
    assert.equal(gewicht.unbekannt, true);
    assert.equal(gewichtUnbekannt, true);
  }
  assert.equal(zeileBestimmen({ gewicht: {} }).gewicht.gross, '?');
  const ohne = zeileBestimmen({ text: 'Rudern', distanzM: 500 });
  assert.equal(ohne.gewicht, null, 'ohne Gewicht kein «?»');
  assert.equal(ohne.gewichtUnbekannt, false);
});

test('Kriterium 5: unbekanntes Gewicht mit Anzahl behält «pro Hand» und «3 Stück», ohne Zahl beim Gewicht', () => {
  const zwei = zeileBestimmen({ gewicht: { anzahl: 2 } }).gewicht;
  assert.equal(zwei.gross, '?');
  assert.equal(lesbar(zwei.zusatz), 'pro Hand');
  assert.equal(lesbar(zwei.vorlesen), 'Gewicht noch nicht bekannt, pro Hand');
  const drei = zeileBestimmen({ gewicht: { kg: 0, anzahl: 3 } }).gewicht;
  assert.equal(drei.gross, '?');
  assert.equal(lesbar(drei.zusatz), '3 Stück');
  assert.equal(lesbar(drei.vorlesen), 'Gewicht noch nicht bekannt, 3 Stück');
});

test('Gewicht: Zahl und «kg» getrennt, «pro Hand» bei 2, «3 Stück» ab 3, Stufe ruhig', () => {
  const eins = zeileBestimmen({ gewicht: { kg: 9, stufe: 'Pro' } });
  assert.deepEqual(
    { ...eins.gewicht },
    {
      gross: '9', klein: 'kg', zusatz: null, vorlesen: '9 kg', unbekannt: false, kg: 9,
    },
  );
  assert.deepEqual(eins.ruhig, ['Pro']);
  const zwei = zeileBestimmen({ gewicht: { kg: 32, anzahl: 2 } }).gewicht;
  assert.equal(lesbar(zwei.zusatz), 'pro Hand');
  assert.equal(zwei.vorlesen, '32 kg pro Hand');
  const drei = zeileBestimmen({ gewicht: { kg: 22.5, anzahl: 3 } }).gewicht;
  assert.equal(drei.gross, '22,5');
  assert.equal(lesbar(drei.zusatz), '3 Stück');
  assert.equal(drei.vorlesen, '3 Stück, je 22,5 kg');
});

test('Gewicht: «kg» ist die Zahl, wie sie dasteht, sonst null (für den Vorschlag, Spec 006)', () => {
  const kg = (wert) => zeileBestimmen({ gewicht: { kg: wert } }).gewicht.kg;
  assert.equal(kg(6.04), 6, 'auf 0,1 kg wie die Anzeige');
  assert.equal(kg(52.5), 52.5);
  for (const wert of [0, -5, null, undefined, '50', Number.NaN]) assert.equal(kg(wert), null, String(wert));
  assert.equal(zeileBestimmen({ gewicht: { kg: 0 } }).gewicht.gross, '?');
});

test('Zeile und Rahmen tragen die Übung für den Vorschlag, der Grund ist noch leer', () => {
  const zeile = zeileBestimmen({
    text: 'Erfundenes Drücken', uebung: 'druecken', wiederholungen: { von: 6, bis: 8 }, gewicht: { kg: null }, steigerung: 2.5,
  });
  assert.equal(zeile.uebung.uebung, 'druecken');
  assert.equal(zeile.uebung.steigerung, 2.5);
  assert.equal(zeile.grund, null);
  assert.equal(zeileBestimmen({ text: 'Ohne Kennung', gewicht: { kg: 20 } }).uebung, null);
  assert.equal(zeileBestimmen({ text: 'Ohne Gewicht', uebung: 'lauf' }).uebung, null);
  const rahmen = rahmenBestimmen({
    text: 'Erfundene Kombi', uebung: 'kombi', runden: 3, gewicht: { kg: null }, teile: [{ text: 'Teil A', wiederholungen: { von: 10 } }],
  });
  assert.equal(rahmen.uebung.uebung, 'kombi');
  assert.equal(rahmen.gewichtStelle, 1, 'nach dem Namen im Unterkopf');
  assert.equal(rahmen.eigenesUnbekannt, true);
});

test('Wiederholungen: Zahl gross, «Wdh.» klein, Spanne und Vorlesetext', () => {
  const einfach = zeileBestimmen({ wiederholungen: { von: 15 } }).menge;
  assert.deepEqual({ ...einfach }, { gross: '15', klein: WDH, vorlesen: '15 Wiederholungen' });
  const spanne = zeileBestimmen({ wiederholungen: { von: 8, bis: 10 } }).menge;
  assert.equal(lesbar(spanne.gross), '8–10');
  assert.equal(spanne.vorlesen, '8 bis 10 Wiederholungen');
  assert.equal(zeileBestimmen({ wiederholungen: { von: 1 } }).menge.vorlesen, '1 Wiederholung');
});

test('Runden ohne Teile stehen in der Menge, bei 1 Runde ohne «1 ×»', () => {
  const wdh = zeileBestimmen({ runden: 4, wiederholungen: { von: 15 } }).menge;
  assert.equal(lesbar(wdh.gross), '4 × 15');
  assert.equal(wdh.klein, WDH);
  assert.equal(wdh.vorlesen, '4 Runden mit 15 Wiederholungen');
  const spanne = zeileBestimmen({ runden: 3, wiederholungen: { von: 8, bis: 10 } }).menge;
  assert.equal(lesbar(spanne.gross), '3 × 8–10');
  assert.equal(spanne.vorlesen, '3 Runden mit 8 bis 10 Wiederholungen');
  const dauer = zeileBestimmen({ runden: 3, dauerMin: 9 }).menge;
  assert.equal(lesbar(dauer.gross), '3 × 9 min');
  assert.equal(dauer.klein, null);
  assert.equal(lesbar(zeileBestimmen({ runden: 1, distanzM: 800 }).menge.gross), '800 m');
  assert.equal(lesbar(zeileBestimmen({ runden: 3 }).menge.gross), '3 Runden');
  assert.equal(zeileBestimmen({ runden: 'drei', dauerMin: 10 }).menge.gross.includes('×'), false);
});

test('Mehrere Mengen: die erste in der Spalte, die weiteren ruhig, mit Runden «je»', () => {
  const ohneRunden = zeileBestimmen({ dauerMin: 10, distanzM: 2000 });
  assert.equal(lesbar(ohneRunden.menge.gross), '10 min');
  assert.deepEqual(ohneRunden.ruhig.map(lesbar), ['2 km']);
  const mitRunden = zeileBestimmen({ runden: 4, dauerMin: 2, distanzM: 400, wiederholungen: { von: 10 } });
  assert.equal(lesbar(mitRunden.menge.gross), '4 × 2 min');
  assert.deepEqual(mitRunden.ruhig.map(lesbar), ['je 400 m', 'je 10 Wdh.']);
});

test('Ruhige Angaben in der Reihenfolge der Spec', () => {
  assert.deepEqual(ruhig({
    hinweis: 'Erfundener Hinweis',
    pause: { sek: 90 },
    reserve: { von: 2, bis: 3 },
    anstrengung: { von: 7, bis: 8 },
    puls: { von: 130, bis: 145 },
    gewicht: { kg: 20, stufe: 'Pro' },
    steigungProzent: 1,
    runden: 3,
    dauerMin: 5,
    distanzM: 400,
  }), [
    'je 400 m', '1 % Steigung', 'Pro', 'Puls 130–145 bpm', 'Anstrengung 7–8 von 10',
    '2–3 Wiederholungen in Reserve', 'Pause 1:30 min', 'Erfundener Hinweis',
  ]);
});

test('Name: Ersatz ohne Beschreibung, keine Zeile ohne Objekt', () => {
  assert.equal(zeileBestimmen({}).name, OHNE_BESCHREIBUNG);
  assert.equal(zeileBestimmen({ text: '  Einlaufen  ' }).name, 'Einlaufen');
  for (const kaputt of [null, undefined, 'Text', 42, ['x']]) assert.equal(zeileBestimmen(kaputt), null);
});

test('Kriterium 4: Bei einem einzelnen geschätzten Wert darf nur « (geschätzt)» umbrechen', () => {
  const { kmh } = zeileBestimmen({ pace: { vonSek: 300, geschaetzt: true } }).tempo;
  assert.equal(lesbar(kmh), 'ca. 12,0 km/h (geschätzt)');
  assert.equal(kmh.replace(' (geschätzt)', '').includes(' '), false, 'Zahl und Einheit bleiben zusammen');
});

test('Rahmen: eigenes unbekanntes Gewicht behält die Anzahl, ohne Zahl beim Gewicht', () => {
  const teile = [{ text: 'Erfundener Teil', dauerMin: 1 }];
  assert.deepEqual(rahmenBestimmen({ text: '2 Runden', runden: 2, gewicht: { anzahl: 2 }, teile }).unterKopf.map(lesbar),
    ['Gewicht noch nicht bekannt, pro Hand']);
  assert.deepEqual(rahmenBestimmen({ text: '2 Runden', runden: 2, gewicht: { kg: 0, anzahl: 3 }, teile }).unterKopf.map(lesbar),
    ['Gewicht noch nicht bekannt, 3 Stück']);
});

test('Kriterium 4: In gross, kmh (ausser «(geschätzt)») und zusatz steht nie ein normales Leerzeichen', () => {
  const zeilen = [
    zeileBestimmen({ runden: 4, wiederholungen: { von: 8, bis: 10 } }),
    zeileBestimmen({ dauerMin: 1.5 }),
    zeileBestimmen({ distanzM: 1000, pace: { vonSek: 285, bisSek: 290, geschaetzt: true } }),
    zeileBestimmen({ gewicht: { kg: 32, anzahl: 2 } }),
    zeileBestimmen({ gewicht: { kg: 24, anzahl: 3 } }),
    zeileBestimmen({ gewicht: { anzahl: 2 } }),
  ];
  for (const zeile of zeilen) {
    for (const text of [zeile.menge?.gross, zeile.tempo?.kmh, zeile.gewicht?.zusatz]) {
      if (text) assert.equal(text.includes(' '), false, JSON.stringify(text));
    }
  }
});

test('Rahmen: Kopf mit Runden, Pause rechts, Name darunter, Teile als Zeilen, unten der Rest', () => {
  const rahmen = rahmenBestimmen({
    text: 'Erfundene Stationen',
    runden: 4,
    pause: { sek: 120 },
    puls: { von: 150, bis: 165 },
    anstrengung: { von: 8 },
    reserve: { von: 2 },
    hinweis: 'Erfundener Hinweis',
    teile: [
      { text: 'Erfundenes Rudern', distanzM: 300, hinweis: 'Runde 1, 3', pause: { sek: 30 } },
      { text: 'Erfundene Wall Balls', wiederholungen: { von: 20 }, gewicht: { kg: 9 } },
    ],
  });
  assert.equal(lesbar(rahmen.kopf), '4 Runden');
  assert.equal(lesbar(rahmen.pause), 'Pause 2 min');
  assert.deepEqual(rahmen.unterKopf, ['Erfundene Stationen']);
  assert.equal(rahmen.teile.length, 2);
  assert.equal(lesbar(rahmen.teile[0].menge.gross), '300 m');
  assert.deepEqual(rahmen.teile[0].ruhig.map(lesbar), ['Pause 30 s', 'Runde 1, 3']);
  assert.equal(rahmen.teile[1].gewicht.gross, '9');
  assert.deepEqual(rahmen.unten.map(lesbar), [
    'Puls 150–165 bpm', 'Anstrengung 8 von 10', '2 Wiederholungen in Reserve', 'Erfundener Hinweis',
  ]);
});

test('Rahmen: Name nur aus derselben Rundenzahl fällt weg, ohne Runden ist der Name der Kopf', () => {
  const teile = [{ text: 'Erfundener Teil', dauerMin: 1 }];
  for (const text of ['6 Runden', '6', '6 runden', `6${NBSP}Runden`]) {
    assert.deepEqual(rahmenBestimmen({ text, runden: 6, teile }).unterKopf, [], text);
  }
  assert.deepEqual(rahmenBestimmen({ text: '5 Runden', runden: 6, teile }).unterKopf, ['5 Runden']);
  const ohne = rahmenBestimmen({ text: 'Erfundener Block', runden: 0, teile });
  assert.equal(ohne.kopf, 'Erfundener Block');
  assert.deepEqual(ohne.unterKopf, []);
  assert.equal(lesbar(rahmenBestimmen({ runden: 1, teile }).kopf), '1 Runde');
});

test('Rahmen: eigene Mengen, Gewicht und Tempo als ruhiger Text, unbekanntes Gewicht ohne Zahl', () => {
  const teile = [{ text: 'Erfundener Teil', dauerMin: 1 }];
  const rahmen = rahmenBestimmen({
    text: 'Erfundener Block', runden: 3, distanzM: 400, gewicht: { stufe: 'Pro' },
    pace: { vonSek: 285, bisSek: 290 }, steigungProzent: 1, teile,
  });
  assert.deepEqual(rahmen.unterKopf.map(lesbar), [
    'Erfundener Block', 'je 400 m', GEWICHT_UNBEKANNT, '4:45–4:50/km · 12,4–12,6 km/h · 1 % Steigung', 'Pro',
  ]);
  assert.equal(rahmen.gewichtUnbekannt, true);
  const bekannt = rahmenBestimmen({ text: 'Erfunden', gewicht: { kg: 16, anzahl: 2 }, teile });
  assert.deepEqual(bekannt.unterKopf.map(lesbar), ['16 kg pro Hand'], 'ohne Runden steht der Name im Kopf');
});

test('schrittAnzeigeBestimmen: Rahmen mit gültigen Teilen, sonst Zeile', () => {
  assert.equal(schrittAnzeigeBestimmen({ runden: 3, teile: [{ text: 'Teil' }] }).art, 'rahmen');
  for (const teile of [[], [null, 'x'], 'kaputt', undefined]) {
    const anzeige = schrittAnzeigeBestimmen({ text: 'Erfunden', runden: 3, dauerMin: 9, teile });
    assert.equal(anzeige.art, 'zeile', JSON.stringify(teile));
    assert.equal(lesbar(anzeige.menge.gross), '3 × 9 min');
  }
  assert.equal(schrittAnzeigeBestimmen(null), null);
  assert.equal(rahmenBestimmen({ teile: [] }), null);
});

test('gewichtHinweisBestimmen: null ohne unbekanntes Gewicht und bei ungültiger Liste', () => {
  for (const liste of [null, undefined, 'Text', [], [null], [schrittAnzeigeBestimmen({ gewicht: { kg: 9 } })]]) {
    assert.equal(gewichtHinweisBestimmen(liste), null, JSON.stringify(liste));
  }
});

test('gewichtHinweisBestimmen: Satz mit oberer Reserve, sonst 2', () => {
  const ohneReserve = gewichtHinweisBestimmen([schrittAnzeigeBestimmen({ gewicht: {} })]);
  assert.equal(ohneReserve, `? heisst: Gewicht noch nicht bekannt. ${startgewichtSatz(null)}`);
  assert.ok(ohneReserve.startsWith(`${FRAGEZEICHEN_SATZ} `));
  assert.match(ohneReserve, /bis noch 2 saubere/);
  const mitReserve = gewichtHinweisBestimmen([
    schrittAnzeigeBestimmen({ text: 'Rudern', distanzM: 500, reserve: { von: 1 } }),
    schrittAnzeigeBestimmen({ gewicht: {}, reserve: { von: 3, bis: 4 } }),
  ]);
  assert.match(mitReserve, /bis noch 4 saubere/, 'Reserve kommt vom Schritt mit unbekanntem Gewicht');
});

test('gewichtHinweisBestimmen: Reserve im Rahmen aus dem Teil ohne Gewicht, sonst die eigene', () => {
  const ausTeil = schrittAnzeigeBestimmen({
    runden: 3, reserve: { von: 1 },
    teile: [{ text: 'Mit Gewicht', gewicht: { kg: 9 } }, { text: 'Ohne', gewicht: {}, reserve: { von: 3, bis: 4 } }],
  });
  assert.match(gewichtHinweisBestimmen([ausTeil]), /bis noch 4 saubere/);
  const eigene = schrittAnzeigeBestimmen({
    runden: 3, reserve: { von: 3 }, teile: [{ text: 'Ohne', gewicht: {} }],
  });
  assert.match(gewichtHinweisBestimmen([eigene]), /bis noch 3 saubere/);
});

test('gewichtHinweisBestimmen: ein Satz pro Einheit, die Reserve des ersten «?» gilt', () => {
  // Heutiges Verhalten festhalten: Der zweite Schritt hätte 3–4, der Satz sagt «noch 2»
  const einheit = [
    schrittAnzeigeBestimmen({ gewicht: {}, reserve: { von: 1, bis: 2 } }),
    schrittAnzeigeBestimmen({ gewicht: {}, reserve: { von: 3, bis: 4 } }),
  ];
  assert.match(gewichtHinweisBestimmen(einheit), /bis noch 2 saubere/);
  // Zwei Einheiten am selben Tag: jede für sich
  const zweite = [schrittAnzeigeBestimmen({ gewicht: {}, reserve: { von: 4 } })];
  assert.match(gewichtHinweisBestimmen(zweite), /bis noch 4 saubere/);
  assert.equal(gewichtHinweisBestimmen([schrittAnzeigeBestimmen({ dauerMin: 10 })]), null);
});

test('Kriterium 9 (Vorbereitung): alle Ausgaben sind reine Texte, Zahlen oder null', () => {
  const pruefen = (wert, pfad) => {
    if (wert === null || ['string', 'number', 'boolean'].includes(typeof wert)) return;
    assert.ok(typeof wert === 'object', pfad);
    for (const [schluessel, inhalt] of Object.entries(wert)) pruefen(inhalt, `${pfad}.${schluessel}`);
  };
  pruefen(schrittAnzeigeBestimmen({
    text: '<b>Erfunden</b>', runden: 2, pace: { vonSek: 285 }, gewicht: { kg: 9, stufe: '<i>x</i>' },
    teile: [{ text: '<img src=x>', wiederholungen: { von: 5 } }],
  }), 'anzeige');
  assert.equal(zeileBestimmen({ text: '<b>Erfunden</b>' }).name, '<b>Erfunden</b>', 'Text bleibt unverändert, die Anzeige setzt ihn mit textContent');
});

test('gewichtBreiteBestimmen: eine Breite pro Einheit, auch aus Teilen im Rahmen, ohne Gewicht null', () => {
  const anzeigen = (schritte) => schritte.map(schrittAnzeigeBestimmen);
  assert.equal(gewichtBreiteBestimmen(anzeigen([{ text: 'Erfunden', dauerMin: 5 }])), null);
  assert.equal(gewichtBreiteBestimmen(anzeigen([{ text: 'Erfunden', gewicht: { kg: 32 } }])), '66px');
  assert.equal(gewichtBreiteBestimmen(anzeigen([{ text: 'Erfunden', gewicht: { kg: 22.5 } }])), '66px', '4 Zeichen passen');
  // «?» zählt als Gewicht: Die Spalte bleibt, damit es untereinander steht
  assert.equal(gewichtBreiteBestimmen(anzeigen([{ text: 'Erfunden', gewicht: { kg: null } }])), '66px');
  // Das breiteste Gewicht der Einheit zählt, auch in einem Teil
  assert.equal(gewichtBreiteBestimmen(anzeigen([
    { text: 'A', gewicht: { kg: 9 } },
    { text: 'B', runden: 3, teile: [{ text: 'B1', gewicht: { kg: 102.5 } }] },
  ])), 'calc(66px + 0.6em)');
  assert.equal(gewichtBreiteBestimmen(anzeigen([{ text: 'Erfunden', gewicht: { kg: 1102.5 } }])), "calc(66px + 1.8em)");
  // Kaputtes fällt weg, nichts bricht
  assert.equal(gewichtBreiteBestimmen(null), null);
  assert.equal(gewichtBreiteBestimmen([null, 'kaputt', { art: 'rahmen' }]), null);
});
