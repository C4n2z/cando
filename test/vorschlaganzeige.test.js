// Tests der Anzeige von Gewichtsvorschlag und Hinweis (Spec 006, Abschnitte 2 und 3, Teil 6-6).
// Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NBSP as NB } from '../src/format.js';
import { planPruefen } from '../src/plan.js';
import { rueckmeldungenOrdnen } from '../src/vorschlag.js';
import {
  GEWICHTE_LADEFEHLER, VORSCHLAG_WORT, anzeigenMitVorschlag, schmerzHinweisBestimmen, uebungOhneGewicht,
} from '../src/vorschlaganzeige.js';
import { gewichtHinweisBestimmen } from '../src/zeile.js';

const TAG = '2027-01-12'; // Dienstag
const lesbar = (text) => text.replaceAll(NB, ' ');

/** Erfundenes, gespeichertes Dokument mit Schlüssel. */
function doc(datum, { id = 'erfunden-kraft', uebungen = [], schmerzen = false, gespeichert } = {}) {
  return {
    schluessel: `rueckmeldung/${datum}_${id}`,
    daten: {
      schema: 1, datum, einheitId: id, anstrengung: 7, schmerzen, uebungen, gespeichert: gespeichert ?? `${datum}T18:00:00.000Z`,
    },
  };
}
const druecken = (kg, ergebnis) => ({ uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg, von: 6, bis: 8, ergebnis });
const tragen = (kg, ergebnis) => ({ uebung: 'erfunden-tragen', name: 'Erfundenes Tragen', kg, anzahl: 2, ergebnis });
const schrittDruecken = (extra = {}) => ({
  text: 'Erfundenes Drücken', uebung: 'erfunden-druecken', runden: 4, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg: null }, steigerung: 2.5, ...extra,
});
const schrittTragen = (extra = {}) => ({
  text: 'Erfundenes Tragen', uebung: 'erfunden-tragen', runden: 4, distanzM: 40, gewicht: { kg: null, anzahl: 2 }, steigerung: 2, ...extra,
});

/** Anzeigen einer erfundenen Einheit am TAG, wie planPruefen sie baut. */
const anzeigenVon = (schritte) => planPruefen({ schema: 1, einheiten: [{ id: 'erfunden-kraft', datum: TAG, schritte }] }, TAG).einheiten[0].anzeigen;
const mit = (schritte, docs, einheitDatum = TAG) => anzeigenMitVorschlag(anzeigenVon(schritte), { einheitDatum, liste: rueckmeldungenOrdnen(docs) });

test('Vorschlag ersetzt «?»: Zahl, «kg», «Vorschlag», vorgelesen, Grund; der Satz zum «?» fällt weg', () => {
  const [zeile] = mit([schrittDruecken()], [doc('2027-01-05', { uebungen: [druecken(50, 'oben')] })]);
  assert.equal(zeile.gewicht.gross, '52,5');
  assert.equal(zeile.gewicht.klein, 'kg');
  assert.equal(zeile.gewicht.unbekannt, false);
  assert.equal(zeile.gewicht.vorschlag, true);
  assert.equal(zeile.gewicht.vorlesen, '52,5 kg, Vorschlag');
  assert.equal(lesbar(zeile.grund), 'Letztes Mal 50 kg, alle Sätze 8. Darum 2,5 kg mehr.');
  assert.equal(zeile.gewichtUnbekannt, false);
  assert.equal(gewichtHinweisBestimmen([zeile]), null, 'kein «?» mehr, kein Satz zum Startgewicht');
  assert.equal(VORSCHLAG_WORT, 'Vorschlag');
});

test('Vorschlag mit zwei Gewichten: «pro Hand» bleibt, vorgelesen «pro Hand, Vorschlag»', () => {
  const [zeile] = mit([schrittTragen()], [doc('2027-01-05', { uebungen: [tragen(24, 'geschafft')] })]);
  assert.equal(zeile.gewicht.gross, '24');
  assert.equal(lesbar(zeile.gewicht.zusatz), 'pro Hand');
  assert.equal(zeile.gewicht.vorlesen, '24 kg pro Hand, Vorschlag');
  assert.equal(lesbar(zeile.grund), 'Letztes Mal 24 kg.');
});

test('Plan nennt ein Gewicht: es gilt; weicht das letzte ab, steht «Letztes Mal …»', () => {
  const docs = [doc('2027-01-05', { uebungen: [druecken(47.5, 'mitte')] })];
  const [anders] = mit([schrittDruecken({ gewicht: { kg: 50 } })], docs);
  assert.equal(anders.gewicht.gross, '50');
  assert.equal(anders.gewicht.vorschlag, undefined);
  assert.equal(lesbar(anders.grund), 'Letztes Mal 47,5 kg.');
  const [gleich] = mit([schrittDruecken({ gewicht: { kg: 47.5 } })], docs);
  assert.equal(gleich.grund, null);
  // Wie die Anzeige auf 0,1 kg: 47,54 im Plan ist 47,5 und weicht nicht ab
  const [gerundet] = mit([schrittDruecken({ gewicht: { kg: 47.54 } })], docs);
  assert.equal(gerundet.grund, null);
  // 0 kg im Plan ist «?», kein Gewicht: dann gilt der Vorschlag
  const [null0] = mit([schrittDruecken({ gewicht: { kg: 0 } })], docs);
  assert.equal(null0.gewicht.gross, '47,5');
  assert.equal(null0.gewicht.vorschlag, true);
});

test('Ohne frühere Rückmeldung, ohne Kennung oder nur Feedback vom selben Tag bleibt «?» mit Satz', () => {
  for (const [schritte, docs, was] of [
    [[schrittDruecken()], [], 'keine Rückmeldungen'],
    [[schrittDruecken()], [doc('2027-01-05', { uebungen: [tragen(20, 'geschafft')] })], 'andere Übung'],
    [[schrittDruecken()], [doc(TAG, { uebungen: [druecken(50, 'oben')] })], 'selber Tag'],
    [[{ ...schrittDruecken(), uebung: undefined }], [doc('2027-01-05', { uebungen: [druecken(50, 'oben')] })], 'ohne Kennung'],
  ]) {
    const [zeile] = mit(schritte, docs);
    assert.equal(zeile.gewicht.gross, '?', was);
    assert.equal(zeile.grund, null, was);
    assert.ok(gewichtHinweisBestimmen([zeile]), was);
  }
});

test('Nach Schmerzen nie mehr, mit Grund; gleiche Übung zweimal: jeder Schritt eigener Vorschlag', () => {
  const docs = [
    doc('2027-01-05', { uebungen: [druecken(50, 'oben')] }),
    doc(TAG, { id: 'erfunden-morgen', schmerzen: true, gespeichert: `${TAG}T07:00:00.000Z` }),
  ];
  const [zeile] = mit([schrittDruecken()], docs);
  assert.equal(zeile.gewicht.gross, '50');
  assert.equal(lesbar(zeile.grund), 'Letztes Mal 50 kg. Du hast Schmerzen oder krank gemeldet, darum nicht mehr.');

  const zweimal = mit([schrittDruecken(), schrittDruecken({ steigerung: undefined })], [docs[0]]);
  assert.deepEqual(zweimal.map((z) => z.gewicht.gross), ['52,5', '50'], 'ohne steigerung nie mehr');
});

test('Rahmen: Teile bekommen Vorschläge; der Satz zum «?» bleibt nur, solange ein «?» übrig ist', () => {
  const rahmen = (teile) => ({ text: 'Erfundene Runde', runden: 3, teile });
  const docs = [doc('2027-01-05', { uebungen: [druecken(50, 'mitte')] })];
  const [voll] = mit([rahmen([schrittDruecken({ runden: undefined })])], docs);
  assert.equal(voll.teile[0].gewicht.gross, '50');
  assert.equal(voll.gewichtUnbekannt, false);
  assert.equal(gewichtHinweisBestimmen([voll]), null);
  const [halb] = mit([rahmen([schrittDruecken({ runden: undefined }), { text: 'Erfunden ohne', wiederholungen: { von: 10 }, gewicht: { kg: null }, reserve: { von: 3, bis: 4 } }])], docs);
  assert.equal(halb.gewichtUnbekannt, true);
  assert.equal(halb.startgewichtReserve, 4, 'Reserve des Teils mit «?»');
  assert.ok(gewichtHinweisBestimmen([halb]));
});

test('Rahmen mit eigener Übung: Unterkopf «20 kg · Vorschlag», Grund als eigene Zeile', () => {
  const schritt = {
    text: 'Erfundene Kombi', uebung: 'erfunden-kombi', runden: 3, gewicht: { kg: null }, teile: [{ text: 'Teil A', wiederholungen: { von: 10 } }],
  };
  const docs = [doc('2027-01-05', { uebungen: [{ uebung: 'erfunden-kombi', name: 'Erfundene Kombi', kg: 20, ergebnis: 'geschafft' }] })];
  const [rahmen] = mit([schritt], docs);
  assert.deepEqual(rahmen.unterKopf.map(lesbar), ['Erfundene Kombi', '20 kg', 'Vorschlag']);
  assert.equal(lesbar(rahmen.grund), 'Letztes Mal 20 kg.');
  assert.equal(rahmen.gewichtUnbekannt, false);
  assert.equal(rahmen.gewicht.unbekannt, false, 'auch das Gewicht selbst gilt nicht mehr als unbekannt');
  assert.equal(rahmen.gewicht.kg, 20);
  const [ohne] = mit([schritt], []);
  assert.deepEqual(ohne.unterKopf.map(lesbar), ['Erfundene Kombi', 'Gewicht noch nicht bekannt']);
});

test('Die übergebenen Anzeigen bleiben unverändert; ohne Liste oder Datum nichts Neues', () => {
  const anzeigen = anzeigenVon([schrittDruecken()]);
  const vorher = JSON.stringify(anzeigen);
  const neu = anzeigenMitVorschlag(anzeigen, { einheitDatum: TAG, liste: rueckmeldungenOrdnen([doc('2027-01-05', { uebungen: [druecken(50, 'oben')] })]) });
  assert.equal(JSON.stringify(anzeigen), vorher);
  assert.notEqual(neu[0], anzeigen[0]);
  assert.equal(anzeigenMitVorschlag(anzeigen, { einheitDatum: 'kaputt', liste: [] })[0].gewicht.gross, '?');
  assert.deepEqual(anzeigenMitVorschlag(null, { einheitDatum: TAG, liste: [] }), []);
});

test('uebungOhneGewicht: nur Übungen mit Kennung und «?», auch in Teilen', () => {
  assert.equal(uebungOhneGewicht(anzeigenVon([schrittDruecken()])), true);
  assert.equal(uebungOhneGewicht(anzeigenVon([schrittDruecken({ gewicht: { kg: 40 } })])), false);
  assert.equal(uebungOhneGewicht(anzeigenVon([{ text: 'Ohne Kennung', gewicht: { kg: null } }])), false);
  assert.equal(uebungOhneGewicht(anzeigenVon([{ text: 'Runde', runden: 2, teile: [schrittDruecken()] }])), true);
  assert.equal(uebungOhneGewicht(null), false);
  assert.equal(GEWICHTE_LADEFEHLER, 'Deine letzten Gewichte lassen sich gerade nicht laden.');
});

test('Hinweis nach Schmerzen: heute, gestern, Wochentag, «am letzten …»; älter als 7 Tage nichts', () => {
  const hinweis = (datum) => schmerzHinweisBestimmen(rueckmeldungenOrdnen([doc(datum, { schmerzen: true })]), TAG);
  const rest = ' Schmerzen oder krank gemeldet. Mach nichts Hartes, bis es vorbei ist. Wird es nicht besser, lass es abklären.';
  assert.equal(hinweis(TAG), `Du hast heute${rest}`);
  assert.equal(hinweis('2027-01-11'), `Du hast gestern${rest}`);
  assert.equal(hinweis('2027-01-07'), `Du hast am Donnerstag${rest}`);
  assert.equal(hinweis('2027-01-06'), `Du hast am Mittwoch${rest}`);
  assert.equal(hinweis('2027-01-05'), `Du hast am letzten Dienstag${rest}`);
  assert.equal(hinweis('2027-01-04'), null, '8 Tage');
  assert.equal(hinweis('2027-01-13'), null, 'Rückmeldung nach heute zählt nicht');
});

test('Hinweis: ein neueres Nein beendet ihn; unklar und Ladefehler geben keinen', () => {
  const stand = (docs) => schmerzHinweisBestimmen(rueckmeldungenOrdnen(docs), TAG);
  assert.equal(stand([doc('2027-01-08', { schmerzen: true }), doc('2027-01-10', { id: 'b' })]), null, 'neueres Nein');
  assert.ok(stand([doc('2027-01-10', { schmerzen: true }), doc('2027-01-08', { id: 'b' })]), 'älteres Nein');
  const unlesbar = { schluessel: 'rueckmeldung/2027-01-10_kaputt', daten: { schema: 2 } };
  // Unbekannt beendet nie: Schmerzen, danach Unlesbares → der Hinweis bleibt
  assert.ok(stand([doc('2027-01-08', { schmerzen: true }), unlesbar]), 'Unlesbares beendet nicht');
  // Unklar: ein Nein, aber danach Unlesbares → kein Hinweis (eigene Auslegung, siehe PR)
  assert.equal(stand([doc('2027-01-08', { id: 'b' }), unlesbar]), null, 'unklar');
  assert.equal(stand([]), null);
  assert.equal(schmerzHinweisBestimmen([], 'kaputt'), null);
});
