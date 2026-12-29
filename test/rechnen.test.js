// Tests der reinen Rechenregeln: Woche, Kopfbereich, Zustände, Testdaten.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datumLang, isoAusDatum, wocheBerechnen, wochentagName } from '../src/datum.js';
import { EMPFEHLUNGEN, kopfBestimmen } from '../src/kopf.js';
import { testdatenErstellen } from '../src/testdaten.js';
import {
  TAG_WORT_ERSATZ, ZUSTAND_WORT, dauerText, planVorhanden, tagWort, tagesbezeichnung, tageszeileBestimmen, trainingsDesTags, zustandBestimmen,
} from '../src/training.js';

const heuteIn = (woche) => woche.filter((t) => t.istHeute).map((t) => t.iso);

test('Kriterium 1: Woche geht von Montag bis Sonntag, heute ist gewählt', () => {
  const woche = wocheBerechnen('2026-12-31');
  assert.deepEqual(woche.map((t) => t.kuerzel), ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
  assert.equal(woche[0].iso, '2026-12-28');
  assert.equal(woche[6].iso, '2027-01-03');
  assert.deepEqual(heuteIn(woche), ['2026-12-31']);
});

test('Kriterium 1: auch am Montag, am Sonntag und am 1. Januar', () => {
  for (const [heute, montag] of [
    ['2026-12-28', '2026-12-28'],
    ['2027-01-03', '2026-12-28'],
    ['2027-01-01', '2026-12-28'],
    ['2024-03-03', '2024-02-26'],
    ['2028-02-29', '2028-02-28'],
  ]) {
    const woche = wocheBerechnen(heute);
    assert.equal(woche[0].iso, montag, heute);
    assert.equal(woche[0].name, 'Montag', heute);
    assert.deepEqual(heuteIn(woche), [heute], heute);
  }
});

test('wocheBerechnen: Schaltjahr hat den 29. Februar', () => {
  assert.ok(wocheBerechnen('2024-02-28').some((t) => t.iso === '2024-02-29'));
});

test('wocheBerechnen: ungültiges Datum gibt einen klaren Fehler', () => {
  assert.throws(() => wocheBerechnen('2026-02-30'), /Ungültiges Datum/);
  assert.throws(() => wocheBerechnen('31.12.2026'), /Ungültiges Datum/);
});

test('wocheBerechnen: der Fehler nennt den Wert nicht, damit kein Inhalt in die Konsole kommt', () => {
  assert.throws(() => wocheBerechnen('erfunden-2026-99'), (fehler) => !fehler.message.includes('erfunden'));
});

test('isoAusDatum: nimmt das lokale Datum', () => {
  assert.equal(isoAusDatum(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
  assert.equal(isoAusDatum(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('datumLang und wochentagName', () => {
  assert.equal(datumLang('2026-12-28'), 'Montag, 28. Dezember');
  assert.equal(datumLang('2027-01-01'), 'Freitag, 1. Januar');
  assert.equal(datumLang('2026-03-01'), 'Sonntag, 1. März');
  assert.equal(wochentagName('2027-01-03'), 'Sonntag');
});

test('kopfBestimmen: mit Wert und Empfehlung', () => {
  const kopf = kopfBestimmen({ wert: 78, empfehlung: 'Durchziehen', begruendung: 'Erfundener Satz.' });
  assert.deepEqual(kopf, {
    wert: 78,
    ringText: '78',
    ringLabel: 'Tagesform 78 von 100',
    einleitung: 'Heute kannst du',
    titel: 'Durchziehen',
    satz: 'Erfundener Satz.',
  });
  assert.deepEqual(EMPFEHLUNGEN, ['Durchziehen', 'Anpassen', 'Locker machen']);
});

test('kopfBestimmen: ohne Wert keine Zahl, keine 0 und keine Empfehlung', () => {
  for (const tagesform of [undefined, null, {}, { wert: null, empfehlung: 'Durchziehen', begruendung: 'x' },
    { wert: Number.NaN }, { wert: '78' }, { wert: -1 }, { wert: 101 }]) {
    const kopf = kopfBestimmen(tagesform);
    assert.equal(kopf.wert, null);
    assert.equal(kopf.ringText, 'Keine Daten');
    assert.doesNotMatch(kopf.ringLabel, /\d/);
    assert.equal(kopf.einleitung, '');
    assert.equal(kopf.titel, 'Noch keine Tagesform');
    assert.ok(!EMPFEHLUNGEN.includes(kopf.titel));
  }
});

test('kopfBestimmen: 0 ist ein echter Wert', () => {
  assert.equal(kopfBestimmen({ wert: 0, empfehlung: 'Locker machen', begruendung: 'x' }).ringText, '0');
});

test('kopfBestimmen: fehlt Empfehlung oder Begründung, wird nichts erfunden', () => {
  for (const tagesform of [
    { wert: 60 },
    { wert: 60, empfehlung: 'Durchziehen' },
    { wert: 60, empfehlung: 'Durchziehen', begruendung: '  ' },
    { wert: 60, empfehlung: 'Vollgas', begruendung: 'x' },
  ]) {
    const kopf = kopfBestimmen(tagesform);
    assert.equal(kopf.ringText, '60');
    assert.equal(kopf.einleitung, '');
    assert.equal(kopf.titel, 'Keine Empfehlung');
    assert.equal(kopf.satz, 'Dafür fehlen heute Angaben. Trainiere nach Gefühl.');
  }
});

test('zustandBestimmen: heute, Zukunft, Vergangenheit', () => {
  const heute = '2026-12-31';
  assert.equal(zustandBestimmen({ erledigt: true }, heute, heute), 'heute');
  assert.equal(zustandBestimmen({ erledigt: false }, heute, heute), 'heute');
  assert.equal(zustandBestimmen({}, '2027-01-01', heute), 'geplant');
  assert.equal(zustandBestimmen({ erledigt: true }, '2027-01-01', heute), 'geplant');
  assert.equal(zustandBestimmen({ erledigt: true }, '2026-12-28', heute), 'erledigt');
  assert.equal(zustandBestimmen({ erledigt: false }, '2026-12-28', heute), 'ausgelassen');
});

test('zustandBestimmen: fehlt die Angabe, ist der Zustand unbekannt, nie ausgelassen', () => {
  for (const einheit of [{}, { erledigt: undefined }, { erledigt: null }, { erledigt: 'ja' }, null]) {
    assert.equal(zustandBestimmen(einheit, '2026-12-28', '2026-12-31'), 'unbekannt');
  }
});

test('Kriterium 4: jeder Zustand hat ein eigenes Wort', () => {
  const woerter = Object.values(ZUSTAND_WORT);
  assert.deepEqual(Object.keys(ZUSTAND_WORT), ['erledigt', 'ausgelassen', 'geplant', 'unbekannt']);
  assert.equal(new Set(woerter).size, woerter.length);
});

test('tagWort: Wort der ersten Einheit, «Ruhe» ohne Einheit, null ohne Plan', () => {
  const plan = [{ datum: '2026-12-28', kurz: 'Tempo' }, { datum: '2026-12-28', kurz: 'Mobil' }];
  assert.equal(tagWort(plan, '2026-12-28'), 'Tempo');
  assert.equal(tagWort(plan, '2026-12-29'), 'Ruhe');
  assert.equal(tagWort([], '2026-12-29'), 'Ruhe');
  assert.equal(tagWort(null, '2026-12-29'), null);
  assert.equal(tagWort(undefined, '2026-12-29'), null);
  assert.equal(planVorhanden([]), true);
  assert.equal(planVorhanden(null), false);
  assert.deepEqual(trainingsDesTags(null, '2026-12-28'), []);
  assert.equal(trainingsDesTags([null, ...plan], '2026-12-28').length, 2);
});

test('tagWort: fehlt «kurz» oder ist es leer, steht «Sport», nie ein leerer Text', () => {
  // Erfundene Einheiten ohne brauchbares Kurzwort
  for (const kurz of [undefined, null, '', '   ']) {
    const plan = [{ datum: '2026-12-28', titel: 'Erfundene Einheit', kurz }];
    assert.equal(tagWort(plan, '2026-12-28'), 'Sport', `kurz = ${JSON.stringify(kurz)}`);
  }
  assert.ok(TAG_WORT_ERSATZ.length <= 6, 'höchstens 6 Zeichen (Spec 002)');
  assert.equal(tagWort([{ datum: '2026-12-28', kurz: ' Kurs ' }], '2026-12-28'), 'Kurs', 'Leerzeichen weg');
});

test('tageszeileBestimmen: Tag und Titel, Ruhetag, ohne Plan nie leer', () => {
  // Erfundene Einheiten
  const plan = [
    { datum: '2026-12-30', titel: 'Erfundener Kurs' },
    { datum: '2026-12-30', titel: 'Erfundene Mobilität' },
    { datum: '2026-12-31', titel: 'Erfundener Lauf' },
    { datum: '2027-01-01', titel: '  ' },
  ];
  const heute = '2026-12-31';
  assert.equal(tageszeileBestimmen(plan, heute, heute), 'Heute: Erfundener Lauf');
  assert.equal(tageszeileBestimmen(plan, '2026-12-30', heute), 'Mittwoch: Erfundener Kurs, Erfundene Mobilität');
  assert.equal(tageszeileBestimmen(plan, '2027-01-01', heute), 'Freitag: Einheit ohne Titel');
  assert.equal(tageszeileBestimmen(plan, '2027-01-02', heute), 'Samstag: Ruhetag');
  assert.equal(tageszeileBestimmen([], heute, heute), 'Heute: Ruhetag', 'leerer Plan ist ein Plan');
  for (const ohne of [null, undefined]) {
    assert.equal(tageszeileBestimmen(ohne, heute, heute), 'Noch kein Trainingsplan da. Er erscheint hier, sobald er eingerichtet ist.');
  }
});

test('tagesbezeichnung und dauerText', () => {
  assert.equal(tagesbezeichnung('2026-12-31', '2026-12-31'), 'Heute');
  assert.equal(tagesbezeichnung('2026-12-29', '2026-12-31'), 'Dienstag');
  assert.equal(dauerText(62), 'ca. 62 min');
  assert.equal(dauerText(44.6), 'ca. 45 min');
  for (const leer of [undefined, null, 0, -5, Number.NaN, '60']) assert.equal(dauerText(leer), 'Dauer unbekannt');
});

test('Testdaten: als erfunden markiert, Woche um das übergebene Datum', () => {
  const daten = testdatenErstellen('2026-12-31');
  assert.equal(daten.erfunden, true);
  const tage = new Set(wocheBerechnen('2026-12-31').map((t) => t.iso));
  assert.ok(daten.plan.einheiten.every((e) => tage.has(e.datum)));
  assert.equal(tagWort(daten.plan.einheiten, '2027-01-02'), 'Ruhe', 'Samstag ist Ruhetag');
  assert.equal(trainingsDesTags(daten.plan.einheiten, '2026-12-30').length, 2, 'Mittwoch hat zwei Einheiten');
});

test('Testdaten: Tageswörter höchstens 6 Zeichen', () => {
  const trainings = testdatenErstellen('2026-12-31').plan.einheiten;
  for (const einheit of trainings) assert.ok([...einheit.kurz].length <= 6, einheit.kurz);
});

// Dauer eines Schritts in Sekunden, aus seinen Angaben (Spec 004). Annahmen:
// - dauerMin, dauerSek, distanzM und wiederholungen gelten pro Runde.
// - Distanz mit Pace: Meter × mittlere Pace. Distanz ohne Pace (Station): 1,5 s pro Meter.
// - Wiederholungen: 3 s pro Wiederholung (obere Grenze).
// - Eine Runde aus Teilen dauert so lange wie ihre Teile zusammen.
// - Pausen liegen zwischen den Runden, also eine weniger als Runden.
function schrittSekunden(schritt) {
  const runden = schritt.runden ?? 1;
  let arbeit;
  if (schritt.dauerMin) arbeit = schritt.dauerMin * 60;
  else if (schritt.dauerSek) arbeit = schritt.dauerSek;
  else if (schritt.teile) arbeit = schritt.teile.reduce((summe, teil) => summe + schrittSekunden(teil), 0);
  else if (schritt.distanzM && schritt.pace) arbeit = (schritt.distanzM / 1000) * ((schritt.pace.vonSek + schritt.pace.bisSek) / 2);
  else if (schritt.wiederholungen) arbeit = (schritt.wiederholungen.bis ?? schritt.wiederholungen.von) * 3;
  else if (schritt.distanzM) arbeit = schritt.distanzM * 1.5;
  assert.ok(arbeit > 0, `Schritt ohne Dauer: ${schritt.text}`);
  return runden * arbeit + (runden - 1) * (schritt.pause?.sek ?? 0);
}

test('Testdaten: Summe der Schritte passt zur Dauer (höchstens 10 % daneben)', () => {
  const trainings = testdatenErstellen('2026-12-31').plan.einheiten;
  const alle = trainings.flatMap((einheit) => (einheit.ausweich ? [einheit, einheit.ausweich] : [einheit]));
  assert.ok(alle.some((einheit) => einheit.titel === 'Stationen ohne Kurs'), 'Ausweichtraining wird mitgeprüft');
  for (const einheit of alle) {
    const summe = einheit.schritte.reduce((s, schritt) => s + schrittSekunden(schritt), 0) / 60;
    assert.ok(Math.abs(summe - einheit.dauerMin) <= einheit.dauerMin * 0.1, `${einheit.titel}: ${summe}`);
  }
});

test('Testdaten: Fälle ohne Tagesform und ohne Plan', () => {
  assert.equal(kopfBestimmen(testdatenErstellen('2026-12-31', 'ohne-tagesform').tagesform).wert, null);
  assert.equal(testdatenErstellen('2026-12-31', 'ohne-plan').plan, null);
});

test('Testdaten: Fall mit Wert, aber ohne Empfehlung', () => {
  const kopf = kopfBestimmen(testdatenErstellen('2026-12-31', 'ohne-empfehlung').tagesform);
  assert.equal(kopf.wert, 61);
  assert.equal(kopf.titel, 'Keine Empfehlung');
});
