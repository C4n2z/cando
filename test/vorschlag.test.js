// Tests des Gewichtsvorschlags (Spec 006, Abschnitt 2). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NBSP as NB } from '../src/format.js';
import { schrittUebung } from '../src/uebung.js';
import { gewichtVorschlagen, rueckmeldungenOrdnen, schmerzenStand } from '../src/vorschlag.js';

const TAG = '2027-01-12';

/** Ein erfundenes, gespeichertes Dokument mit Schlüssel. */
function doc(datum, { id = 'erfunden-kraft', uebungen = [], schmerzen = false, gespeichert, ...rest } = {}) {
  return {
    schluessel: `rueckmeldung/${datum}_${id}`,
    daten: {
      schema: 1,
      datum,
      einheitId: id,
      anstrengung: 7,
      schmerzen,
      uebungen,
      gespeichert: gespeichert === undefined ? `${datum}T18:00:00.000Z` : gespeichert,
      ...rest,
    },
  };
}
const druecken = (kg, ergebnis, extra = {}) => ({ uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg, von: 6, bis: 8, ergebnis, ...extra });
const tragen = (kg, ergebnis, extra = {}) => ({ uebung: 'erfunden-tragen', name: 'Erfundenes Tragen', kg, ergebnis, ...extra });
const schrittDruecken = (extra = {}) => ({
  text: 'Erfundenes Drücken', uebung: 'erfunden-druecken', steigerung: 2.5, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg: null }, ...extra,
});
const schrittTragen = (extra = {}) => ({ text: 'Erfundenes Tragen', uebung: 'erfunden-tragen', gewicht: {}, ...extra });

const vorschlag = (schritt, docs, einheitDatum = TAG) => gewichtVorschlagen({
  schritt, einheitDatum, liste: rueckmeldungenOrdnen(docs),
});
const erwartet = (kg, grund) => ({ art: 'vorschlag', kg, grund: grund.replaceAll('_', NB) });

test('schrittUebung: Übung eines einzelnen Schritts, sonst null', () => {
  assert.equal(schrittUebung(schrittDruecken()).uebung, 'erfunden-druecken');
  assert.equal(schrittUebung(schrittDruecken()).steigerung, 2.5);
  assert.equal(schrittUebung({ uebung: 'erfunden-druecken' }), null, 'ohne gewicht');
  assert.equal(schrittUebung({ uebung: 'Erfunden', gewicht: {} }), null);
  assert.equal(schrittUebung(null), null);
});

test('rueckmeldungenOrdnen: neueste zuerst, am selben Tag nach Zeitpunkt, sonst nach Schlüssel', () => {
  const liste = rueckmeldungenOrdnen([
    doc('2027-01-05', { id: 'a' }),
    doc('2027-01-08', { id: 'b', gespeichert: '2027-01-08T07:00:00.000Z' }),
    doc('2027-01-08', { id: 'c', gespeichert: '2027-01-08T19:00:00.000Z' }),
    doc('2027-01-08', { id: 'd', gespeichert: null }),
    doc('2027-01-09', { id: 'e', gespeichert: 'kaputt' }),
    doc('2027-01-09', { id: 'f', gespeichert: 'kaputt' }),
  ]);
  assert.deepEqual(liste.map((e) => e.schluessel.slice(24)), ['f', 'e', 'c', 'b', 'd', 'a']);
  assert.equal(liste[0].rueckmeldung.einheitId, 'f');
  assert.equal(liste[0].gespeichert, null);
});

test('rueckmeldungenOrdnen: Unlesbares mit Datum aus dem Schlüssel, zuoberst am Tag; ohne Datum fällt es weg', () => {
  const zuNeu = { schluessel: 'rueckmeldung/2027-01-08_neu', daten: { schema: 2 } };
  const falscherSchluessel = { ...doc('2027-01-08', { id: 'echt' }), schluessel: 'rueckmeldung/2027-01-07_anders' };
  const liste = rueckmeldungenOrdnen([
    doc('2027-01-08', { id: 'spaet', gespeichert: '2027-01-08T23:59:00.000Z' }),
    zuNeu,
    falscherSchluessel,
    { schluessel: 'rueckmeldung/kaputt', daten: { schema: 2 } },
    { schluessel: 42, daten: {} },
    null,
  ]);
  assert.deepEqual(liste.map((e) => [e.datum, e.rueckmeldung === null]), [
    ['2027-01-08', true], ['2027-01-08', false], ['2027-01-07', true],
  ]);
  assert.deepEqual(rueckmeldungenOrdnen(null), []);
});

test('schmerzenStand: neueste klare Meldung zählt, egal wie alt', () => {
  const stand = (docs, bis = TAG) => schmerzenStand(rueckmeldungenOrdnen(docs), bis);
  assert.deepEqual(stand([]), { zustand: 'nein' });
  assert.deepEqual(stand([doc('2027-01-10', { schmerzen: true })]), { zustand: 'ja', datum: '2027-01-10' });
  assert.deepEqual(stand([doc('2027-01-10', { schmerzen: true }), doc('2027-01-11')]), { zustand: 'nein' });
  // Sehr alt, ohne späteres Nein: gilt weiter
  assert.deepEqual(stand([doc('2026-11-20', { schmerzen: true })]), { zustand: 'ja', datum: '2026-11-20' });
  // Tag der Einheit zählt, später nicht
  assert.deepEqual(stand([doc(TAG, { schmerzen: true })]), { zustand: 'ja', datum: TAG });
  assert.deepEqual(stand([doc('2027-01-13', { schmerzen: true })]), { zustand: 'nein' });
});

test('schmerzenStand: Unbekannt beendet nie, erst ein klares Nein', () => {
  const stand = (docs) => schmerzenStand(rueckmeldungenOrdnen(docs), TAG);
  const unbekannt = (datum) => doc(datum, { id: 'unbekannt', schmerzen: 'vielleicht' });
  const zuNeu = (datum) => ({ schluessel: `rueckmeldung/${datum}_neu`, daten: { schema: 2 } });
  assert.deepEqual(stand([doc('2027-01-09', { schmerzen: true }), unbekannt('2027-01-10')]), { zustand: 'ja', datum: '2027-01-09' });
  assert.deepEqual(stand([doc('2027-01-09', { schmerzen: true }), zuNeu('2027-01-10')]), { zustand: 'ja', datum: '2027-01-09' });
  assert.deepEqual(stand([doc('2027-01-09'), unbekannt('2027-01-10')]), { zustand: 'unklar' });
  assert.deepEqual(stand([unbekannt('2027-01-10')]), { zustand: 'unklar' });
  // Unlesbares am selben Tag gilt als neuer: aus Nein wird unklar
  assert.deepEqual(stand([doc('2027-01-10'), zuNeu('2027-01-10')]), { zustand: 'unklar' });
  assert.deepEqual(stand([
    doc('2027-01-10', { id: 'a', gespeichert: null }), doc('2027-01-10', { id: 'z', schmerzen: 'vielleicht', gespeichert: null }),
  ]), { zustand: 'unklar' }, 'Nein und Unbekannt in unklarer Reihenfolge');
  assert.deepEqual(schmerzenStand(rueckmeldungenOrdnen([doc('2027-01-10')]), undefined), { zustand: 'unklar' }, 'ohne Datum');
  assert.deepEqual(schmerzenStand([], 'kaputt'), { zustand: 'unklar' });
});

test('schmerzenStand: bei unklarer Reihenfolge am selben Tag zählen die Schmerzen', () => {
  const stand = (docs) => schmerzenStand(rueckmeldungenOrdnen(docs), TAG);
  const ohneZeit = { gespeichert: null };
  // Schlüssel «z» wäre neuer, trotzdem zählen die Schmerzen von «a»
  assert.deepEqual(stand([
    doc('2027-01-10', { id: 'a', schmerzen: true, ...ohneZeit }), doc('2027-01-10', { id: 'z', ...ohneZeit }),
  ]), { zustand: 'ja', datum: '2027-01-10' });
  assert.deepEqual(stand([
    doc('2027-01-10', { id: 'a', schmerzen: true }), doc('2027-01-10', { id: 'z' }),
  ]), { zustand: 'ja', datum: '2027-01-10' }, 'gleicher Zeitpunkt');
  // Klare Reihenfolge: das spätere Nein beendet
  assert.deepEqual(stand([
    doc('2027-01-10', { id: 'a', schmerzen: true, gespeichert: '2027-01-10T07:00:00.000Z' }), doc('2027-01-10', { id: 'z' }),
  ]), { zustand: 'nein' });
  // Mit Zeitpunkt ist neuer als ohne
  assert.deepEqual(stand([
    doc('2027-01-10', { id: 'a', schmerzen: true, ...ohneZeit }), doc('2027-01-10', { id: 'b' }),
  ]), { zustand: 'nein' });
});

test('Tabelle: alle Sätze oben → + steigerung', () => {
  assert.deepEqual(vorschlag(schrittDruecken(), [doc('2027-01-05', { uebungen: [druecken(50, 'oben')] })]),
    erwartet(52.5, 'Letztes Mal 50_kg, alle Sätze 8. Darum 2,5_kg mehr.'));
});

test('Tabelle: dazwischen → gleich, Zahlen aus der Spanne der Rückmeldung', () => {
  assert.deepEqual(vorschlag(schrittDruecken(), [doc('2027-01-05', { uebungen: [druecken(50, 'mitte')] })]),
    erwartet(50, 'Letztes Mal 50_kg, 6 bis 7 Wiederholungen. Darum gleich viel.'));
  const zehn = { wiederholungen: { von: 8, bis: 10 } };
  assert.deepEqual(vorschlag(schrittDruecken(zehn), [doc('2027-01-05', { uebungen: [druecken(40, 'mitte', { von: 8, bis: 10 })] })]),
    erwartet(40, 'Letztes Mal 40_kg, 8 bis 9 Wiederholungen. Darum gleich viel.'));
  const neun = { wiederholungen: { von: 8, bis: 9 } };
  assert.deepEqual(vorschlag(schrittDruecken(neun), [doc('2027-01-05', { uebungen: [druecken(40, 'mitte', { von: 8, bis: 9 })] })]),
    erwartet(40, 'Letztes Mal 40_kg, 8 Wiederholungen. Darum gleich viel.'));
});

test('Tabelle: darunter einmal → nochmals gleich, zweimal mit gleichem Gewicht → weniger', () => {
  assert.deepEqual(vorschlag(schrittDruecken(), [doc('2027-01-05', { uebungen: [druecken(50, 'unten')] })]),
    erwartet(50, 'Letztes Mal 50_kg, unter 6 Wiederholungen. Darum nochmals gleich viel.'));
  const zweimal = (kg, schritt = schrittDruecken()) => vorschlag(schritt, [
    doc('2027-01-01', { uebungen: [druecken(kg, 'unten')] }), doc('2027-01-05', { uebungen: [druecken(kg, 'unten')] }),
  ]);
  assert.deepEqual(zweimal(50), erwartet(47.5, 'Zweimal unter 6 Wiederholungen mit 50_kg. Darum weniger.'));
  assert.equal(zweimal(60).kg, 57.5);
  assert.equal(zweimal(51).kg, 47.5, 'Grenze 48,5 abgerundet auf 47,5');
  assert.equal(zweimal(47).kg, 45, '44,65 gerundet auf 45, nicht 42,5');
  assert.equal(zweimal(11.5).kg, 10, '10,925 gerundet auf 10, nicht 7,5');
  assert.equal(zweimal(10).kg, 7.5, '9,5 gerundet ergäbe 10: nicht tiefer, darum 7,5');
  assert.equal(zweimal(5).kg, 2.5, '4,75 gerundet ergäbe 5: nicht tiefer, darum 2,5');
  assert.deepEqual(zweimal(2.5), erwartet(2.5, 'Letztes Mal 2,5_kg, unter 6 Wiederholungen. Darum nochmals gleich viel.'), 'kleiner als eine Stufe');
  assert.equal(zweimal(20, schrittDruecken({ steigerung: undefined })).kg, 19, 'ohne steigerung 1 kg als Stufe');
  assert.deepEqual(zweimal(2), erwartet(2, 'Letztes Mal 2_kg, unter 6 Wiederholungen. Darum nochmals gleich viel.'), 'unter einer Stufe');
  // Anderes Gewicht oder andere Spanne davor: erstes Mal
  assert.equal(vorschlag(schrittDruecken(), [
    doc('2027-01-01', { uebungen: [druecken(52.5, 'unten')] }), doc('2027-01-05', { uebungen: [druecken(50, 'unten')] }),
  ]).kg, 50);
  assert.equal(vorschlag(schrittDruecken(), [
    doc('2027-01-01', { uebungen: [druecken(50, 'unten', { von: 8, bis: 10 })] }), doc('2027-01-05', { uebungen: [druecken(50, 'unten')] }),
  ]).kg, 50);
  // «Zweimal nacheinander»: die zwei neuesten zu dieser Übung, Rückmeldungen ohne sie zählen nicht
  assert.equal(vorschlag(schrittDruecken(), [
    doc('2027-01-01', { id: 'x', uebungen: [druecken(50, 'unten')] }), doc('2027-01-03', { id: 'y', uebungen: [tragen(20, 'geschafft')] }),
    doc('2027-01-05', { uebungen: [druecken(50, 'unten')] }),
  ]).kg, 47.5);
  assert.equal(vorschlag(schrittDruecken(), [
    doc('2027-01-01', { id: 'x', uebungen: [druecken(50, 'unten')] }), doc('2027-01-03', { id: 'y', uebungen: [druecken(50, 'mitte')] }),
    doc('2027-01-05', { uebungen: [druecken(50, 'unten')] }),
  ]).kg, 50);
});

test('Tabelle: ohne Spanne → gleich, zweimal nicht geschafft → nicht mehr', () => {
  assert.deepEqual(vorschlag(schrittTragen(), [doc('2027-01-05', { uebungen: [tragen(32, 'geschafft')] })]),
    erwartet(32, 'Letztes Mal 32_kg.'));
  assert.deepEqual(vorschlag(schrittTragen(), [doc('2027-01-05', { uebungen: [tragen(32, 'nicht')] })]),
    erwartet(32, 'Letztes Mal 32_kg.'));
  assert.deepEqual(vorschlag(schrittTragen(), [
    doc('2027-01-01', { uebungen: [tragen(32, 'nicht')] }), doc('2027-01-05', { uebungen: [tragen(32, 'nicht')] }),
  ]), erwartet(32, 'Zweimal nicht geschafft mit 32_kg. Darum nicht mehr.'));
});

test('Nie mehr: steigerung fehlt oder über 500 kg → gleich viel', () => {
  assert.deepEqual(vorschlag(schrittDruecken({ steigerung: undefined }), [doc('2027-01-05', { uebungen: [druecken(50, 'oben')] })]),
    erwartet(50, 'Letztes Mal 50_kg, alle Sätze 8. Darum gleich viel.'));
  assert.deepEqual(vorschlag(schrittDruecken(), [doc('2027-01-05', { uebungen: [druecken(499, 'oben')] })]),
    erwartet(499, 'Letztes Mal 499_kg, alle Sätze 8. Darum gleich viel.'));
  assert.equal(vorschlag(schrittDruecken(), [doc('2027-01-05', { uebungen: [druecken(497.5, 'oben')] })]).kg, 500);
});

test('Nie mehr: älter als 28 Tage, in ganzen Wochen abgerundet', () => {
  assert.deepEqual(vorschlag(schrittDruecken(), [doc('2026-12-08', { uebungen: [druecken(50, 'oben')] })]),
    erwartet(50, 'Letztes Mal 50_kg vor 5 Wochen. Beginne eher leichter.'));
  assert.equal(vorschlag(schrittDruecken(), [doc('2026-12-15', { uebungen: [druecken(50, 'oben')] })]).kg, 52.5, 'genau 28 Tage');
  assert.equal(vorschlag(schrittDruecken(), [doc('2026-12-14', { uebungen: [druecken(50, 'oben')] })]).grund,
    `Letztes Mal 50${NB}kg vor 4 Wochen. Beginne eher leichter.`);
});

test('Nie mehr: Schmerzen in der neuesten Rückmeldung, auch vom Tag der Einheit und zu einer anderen Einheit', () => {
  const grund = `Letztes Mal 50${NB}kg. Du hast Schmerzen oder krank gemeldet, darum nicht mehr.`;
  const basis = doc('2027-01-05', { uebungen: [druecken(50, 'oben')] });
  assert.deepEqual(vorschlag(schrittDruecken(), [basis, doc(TAG, { id: 'morgen', schmerzen: true })]), erwartet(50, grund));
  assert.deepEqual(vorschlag(schrittDruecken(), [doc('2027-01-05', { uebungen: [druecken(50, 'oben')], schmerzen: true })]), erwartet(50, grund));
  // Auch wenn die Tabelle gleich ergibt, steht der Grund zu den Schmerzen
  assert.equal(vorschlag(schrittTragen(), [doc('2027-01-05', { uebungen: [tragen(32, 'geschafft')], schmerzen: true })]).grund,
    `Letztes Mal 32${NB}kg. Du hast Schmerzen oder krank gemeldet, darum nicht mehr.`);
  // Ein klares Nein danach beendet es
  assert.equal(vorschlag(schrittDruecken(), [doc('2027-01-04', { id: 'x', schmerzen: true }), basis]).kg, 52.5);
});

test('Nie mehr: Schmerzen unklar oder neuere Rückmeldung unlesbar', () => {
  const basis = doc('2027-01-05', { uebungen: [druecken(50, 'oben')] });
  assert.deepEqual(vorschlag(schrittDruecken(), [basis, doc('2027-01-08', { id: 'x', schmerzen: null })]),
    erwartet(50, 'Letztes Mal 50_kg. Ob du noch Schmerzen hast oder krank bist, ist unklar, darum nicht mehr.'));
  const zuNeu = (datum) => ({ schluessel: `rueckmeldung/${datum}_neu`, daten: { schema: 2 } });
  // zu-neu, danach ein klares Nein: Schmerzen sind nein, aber die zu-neue könnte die Übung enthalten
  assert.deepEqual(vorschlag(schrittDruecken(), [basis, zuNeu('2027-01-07'), doc('2027-01-09', { id: 'y' })]),
    erwartet(50, 'Letztes Mal 50_kg. Eine neuere Rückmeldung lässt sich nicht lesen, darum nicht mehr.'));
  // Am selben Tag wie «letzte» gilt sie als neuer, am Tag der Einheit zählt sie auch
  assert.equal(vorschlag(schrittDruecken(), [basis, zuNeu('2027-01-05'), doc('2027-01-09', { id: 'y' })]).kg, 50);
  assert.equal(vorschlag(schrittDruecken(), [doc('2027-01-09', { uebungen: [druecken(50, 'oben')] }), zuNeu(TAG)]).kg, 50);
  // Älter als «letzte» oder nach dem Tag der Einheit: stört nicht
  assert.equal(vorschlag(schrittDruecken(), [zuNeu('2027-01-03'), doc('2027-01-04', { id: 'y' }), basis]).kg, 52.5);
  assert.equal(vorschlag(schrittDruecken(), [basis, zuNeu('2027-01-13')]).kg, 52.5);
});

test('Nie mehr: Spanne im Plan geändert', () => {
  const docs = [doc('2027-01-05', { uebungen: [druecken(50, 'oben')] })];
  assert.deepEqual(vorschlag(schrittDruecken({ wiederholungen: { von: 8, bis: 10 } }), docs),
    erwartet(50, 'Letztes Mal 50_kg mit 6 bis 8 Wiederholungen.'));
  assert.deepEqual(vorschlag(schrittTragen({ wiederholungen: { von: 10 } }), [doc('2027-01-05', { uebungen: [tragen(32, 'geschafft', { von: 8 })] })]),
    erwartet(32, 'Letztes Mal 32_kg mit 8 Wiederholungen.'));
});

test('Reihenfolge der Gründe: Schmerzen vor 28 Tagen vor Spanne; weniger bleibt weniger', () => {
  const alt = doc('2026-12-01', { uebungen: [druecken(50, 'oben')], schmerzen: true });
  const neueSpanne = schrittDruecken({ wiederholungen: { von: 8, bis: 10 } });
  assert.match(vorschlag(neueSpanne, [alt]).grund, /Schmerzen/);
  assert.match(vorschlag(neueSpanne, [{ ...alt, daten: { ...alt.daten, schmerzen: false } }]).grund, /vor 6 Wochen/);
  const weniger = vorschlag(schrittDruecken(), [
    doc('2027-01-01', { uebungen: [druecken(50, 'unten')] }), doc('2027-01-05', { uebungen: [druecken(50, 'unten')], schmerzen: true }),
  ]);
  assert.deepEqual(weniger, erwartet(47.5, 'Zweimal unter 6 Wiederholungen mit 50_kg. Darum weniger.'));
});

test('Nur Rückmeldungen vor dem Tag der Einheit zählen für das Gewicht', () => {
  assert.equal(vorschlag(schrittDruecken(), [doc(TAG, { uebungen: [druecken(50, 'oben')] })]), null);
  assert.equal(vorschlag(schrittDruecken(), [
    doc('2027-01-05', { uebungen: [druecken(50, 'mitte')] }), doc(TAG, { id: 'heute', uebungen: [druecken(60, 'oben')] }),
  ]).kg, 50);
  assert.equal(vorschlag(schrittDruecken(), [doc('2027-01-05', { uebungen: [druecken(50, 'oben')] })], 'kein-datum'), null);
});

test('Jeder Schritt bekommt seinen eigenen Vorschlag, eine doppelte Übung in der Rückmeldung zählt zuletzt', () => {
  const docs = [doc('2027-01-05', { uebungen: [druecken(40, 'mitte'), druecken(50, 'oben')] })];
  assert.equal(vorschlag(schrittDruecken(), docs).kg, 52.5);
  // Derselbe Übungsname mit anderer Spanne im zweiten Schritt: eigener Vorschlag
  assert.deepEqual(vorschlag(schrittDruecken({ wiederholungen: { von: 3, bis: 5 } }), docs),
    erwartet(50, 'Letztes Mal 50_kg mit 6 bis 8 Wiederholungen.'));
});

test('Plan nennt ein Gewicht: es gilt, Hinweis nur bei Abweichung', () => {
  const docs = [doc('2027-01-05', { uebungen: [tragen(6, 'geschafft')] })];
  assert.deepEqual(vorschlag(schrittTragen({ gewicht: { kg: 8 } }), docs), { art: 'plan', hinweis: `Letztes Mal 6${NB}kg.` });
  assert.deepEqual(vorschlag(schrittTragen({ gewicht: { kg: 6 } }), docs), { art: 'plan', hinweis: null });
  assert.deepEqual(vorschlag(schrittTragen({ gewicht: { kg: 8, anzahl: 2 } }), docs), { art: 'plan', hinweis: null }, 'andere Anzahl');
});

test('Ohne Grundlage kein Vorschlag: keine Rückmeldung, keine Übung, andere Anzahl Gewichte', () => {
  const docs = [doc('2027-01-05', { uebungen: [tragen(20, 'geschafft')] })];
  assert.equal(vorschlag(schrittDruecken(), docs), null);
  assert.equal(vorschlag(schrittTragen(), []), null);
  assert.equal(vorschlag({ text: 'Ohne Kennung', gewicht: {} }, docs), null);
  assert.equal(vorschlag(schrittTragen({ gewicht: { anzahl: 2 } }), docs), null, '20 kg in einer Hand sind nicht 20 kg pro Hand');
  assert.equal(vorschlag(schrittTragen({ gewicht: { anzahl: 2 } }), [doc('2027-01-05', { uebungen: [tragen(20, 'geschafft', { anzahl: 2 })] })]).kg, 20);
  assert.equal(vorschlag(schrittTragen({ gewicht: { anzahl: 1 } }), docs).kg, 20, 'fehlend zählt als 1');
  assert.equal(gewichtVorschlagen({ schritt: schrittTragen(), einheitDatum: TAG, liste: null }), null);
});
