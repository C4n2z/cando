// Tests der Regeln für die Auswertung (Spec 007, Teil 7-1). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUSWERTUNG_SCHEMA, ZONE_OHNE_ZEIT, auswertungAnzeigeBestimmen, auswertungDauerText, auswertungFuerEinheit,
  auswertungLadefehlerZeigen, auswertungMoeglich, auswertungPruefen, auswertungSchluessel, coachPruefen,
  dauerTeile, distanzKmText, zonenBereichText, zonenPruefen, zonenZeitText,
} from '../src/auswertung.js';
import { BIS, NBSP as NB } from '../src/format.js';
import { erledigtBestimmen } from '../src/formular.js';

const DATUM = '2026-12-28';
const ID = 'erfunden-lauf';
const SCHLUESSEL = `auswertung/${DATUM}_${ID}`;

/** Gültige erfundene Zonen, Zone 1 bis 5. */
const zonen = (sek = [480, 1080, 2520, 600, 0]) => [
  { zone: 1, von: 110, bis: 135, sek: sek[0] },
  { zone: 2, von: 136, bis: 150, sek: sek[1] },
  { zone: 3, von: 151, bis: 165, sek: sek[2] },
  { zone: 4, von: 166, bis: 180, sek: sek[3] },
  { zone: 5, von: 181, sek: sek[4] },
];

/** Gültiges erfundenes Dokument, «mehr» überschreibt Felder. */
const dokument = (mehr = {}) => ({
  schema: 1,
  datum: DATUM,
  einheitId: ID,
  titel: 'Erfundener Lauf',
  ort: 'Erfundenes Dorf',
  art: 'lauf',
  quelle: 'garmin',
  erstellt: '2026-12-28T19:00:00.000Z',
  dauerSek: 4680,
  distanzM: 12400,
  paceSek: 374,
  puls: { schnitt: 152, max: 171 },
  zonen: zonen(),
  coach: ['Erfundener Absatz eins.', 'Erfundener Absatz zwei.'],
  ...mehr,
});

const pruefen = (mehr) => auswertungPruefen(dokument(mehr), SCHLUESSEL);
const ok = (mehr) => {
  const ergebnis = pruefen(mehr);
  assert.equal(ergebnis.zustand, 'ok');
  return ergebnis.auswertung;
};

test('auswertungSchluessel: nur mit gültigem Datum und gültiger id', () => {
  assert.equal(auswertungSchluessel(DATUM, ID), SCHLUESSEL);
  assert.equal(auswertungSchluessel('2026-02-30', ID), null);
  assert.equal(auswertungSchluessel(DATUM, 'Gross'), null);
  assert.equal(auswertungSchluessel(DATUM, ''), null);
});

test('auswertungPruefen: gültiges Dokument, unbekannte Felder werden ignoriert', () => {
  const auswertung = ok({ unbekannt: 'erfunden' });
  assert.deepEqual(auswertung, {
    datum: DATUM,
    einheitId: ID,
    titel: 'Erfundener Lauf',
    ort: 'Erfundenes Dorf',
    art: 'lauf',
    quelle: 'garmin',
    dauerSek: 4680,
    distanzM: 12400,
    paceSek: 374,
    pulsSchnitt: 152,
    pulsMax: 171,
    zonen: zonenPruefen(zonen()),
    coach: ['Erfundener Absatz eins.', 'Erfundener Absatz zwei.'],
    // Spec 007, 7-4 und 7-5: ohne Ziel, km, Verlauf und Strecke sind diese Teile leer
    ziel: { puls: null, pace: null },
    km: { schnellsterSek: null, langsamsterSek: null },
    verlauf: null,
    strecke: null,
    // Spec 008: ohne Kennung bei Garmin und ohne Stand des Coach-Texts (von Hand eingetragen)
    quelleId: null,
    coachStand: null,
  });
  assert.equal(AUSWERTUNG_SCHEMA, 1);
});

test('Spec 008: auswertungPruefen liest quelleId (nur Ziffern) und coachStand', () => {
  assert.equal(ok({ quelleId: '11111111111', coachStand: 'offen' }).quelleId, '11111111111');
  assert.equal(ok({ coachStand: 'fertig' }).coachStand, 'fertig');
  assert.equal(ok({ coachStand: 'ohne' }).coachStand, 'ohne');
  assert.equal(ok({ quelleId: 11111111111 }).quelleId, null, 'gespeichert wird sie als Text');
  assert.equal(ok({ quelleId: '12a' }).quelleId, null);
  assert.equal(ok({ coachStand: 'erfunden' }).coachStand, null);
});

test('auswertungPruefen: ohne gültiges datum, einheitId oder dauerSek keine Auswertung', () => {
  assert.equal(auswertungPruefen(null, SCHLUESSEL).zustand, 'unlesbar');
  assert.equal(auswertungPruefen([], SCHLUESSEL).zustand, 'unlesbar');
  for (const mehr of [
    { datum: '2026-13-01' }, { datum: undefined }, { einheitId: 'Erfunden' }, { einheitId: undefined },
    { dauerSek: undefined }, { dauerSek: 0 }, { dauerSek: 86401 }, { dauerSek: '4680' }, { dauerSek: Number.NaN },
    { schema: undefined }, { schema: 0 }, { schema: '1' },
  ]) {
    assert.equal(pruefen(mehr).zustand, 'unlesbar', JSON.stringify(mehr));
  }
  assert.equal(ok({ dauerSek: 1 }).dauerSek, 1);
  assert.equal(ok({ dauerSek: 86400 }).dauerSek, 86400);
});

test('auswertungPruefen: datum und einheitId müssen genau zum Schlüssel passen', () => {
  assert.equal(pruefen({ datum: '2026-12-29' }).zustand, 'unlesbar');
  assert.equal(pruefen({ einheitId: 'erfunden-anders' }).zustand, 'unlesbar');
  assert.equal(auswertungPruefen(dokument(), `auswertung/${DATUM}_erfunden-anders`).zustand, 'unlesbar');
  assert.equal(auswertungPruefen(dokument(), `rueckmeldung/${DATUM}_${ID}`).zustand, 'unlesbar');
});

test('auswertungPruefen: höheres schema wird ignoriert', () => {
  assert.equal(pruefen({ schema: 2 }).zustand, 'zu-neu');
});

test('auswertungPruefen: ungültige einzelne Teile fallen einzeln weg (Kriterium 2)', () => {
  const ohne = ok({
    titel: '  ', ort: 7, art: 'schwimmen', quelle: '', distanzM: 0, paceSek: 119, puls: { schnitt: 231 }, zonen: [], coach: [],
  });
  assert.deepEqual(
    [ohne.titel, ohne.ort, ohne.art, ohne.quelle, ohne.distanzM, ohne.paceSek, ohne.pulsSchnitt, ohne.zonen, ohne.coach],
    [null, null, null, null, null, null, null, null, null],
  );
  assert.equal(ohne.dauerSek, 4680, 'der Rest bleibt');
  assert.equal(ok({ distanzM: 300001 }).distanzM, null);
  assert.equal(ok({ distanzM: 300000 }).distanzM, 300000);
  assert.equal(ok({ paceSek: 1201 }).paceSek, null);
  assert.equal(ok({ paceSek: 120 }).paceSek, 120);
  assert.equal(ok({ puls: { schnitt: 29 } }).pulsSchnitt, null);
  assert.equal(ok({ puls: 152 }).pulsSchnitt, null);
  assert.equal(ok({ puls: { schnitt: 30 } }).pulsSchnitt, 30);
  for (const art of ['lauf', 'kraft', 'kurs', 'geraet', 'anderes']) assert.equal(ok({ art }).art, art);
});

test('zonenPruefen: nur alle fünf gültig, sonst fehlt der Teil', () => {
  assert.equal(zonenPruefen(zonen()).length, 5);
  assert.equal(zonenPruefen(zonen())[4].bis, null, 'Zone 5 ohne bis');
  // Reihenfolge im Dokument spielt keine Rolle
  assert.deepEqual(zonenPruefen([...zonen()].reverse()), zonenPruefen(zonen()));
  const mit = (nummer, mehr) => zonen().map((z) => (z.zone === nummer ? { ...z, ...mehr } : z));
  const falsch = {
    'nur vier': zonen().slice(0, 4),
    'sechs': [...zonen(), { zone: 5, von: 200, sek: 0 }],
    'doppelte Nummer': mit(4, { zone: 3 }),
    'fehlende Nummer': mit(5, { zone: 6 }),
    'Überschneidung': mit(3, { von: 150 }),
    'bis fehlt vor Zone 5': mit(2, { bis: undefined }),
    'bis kleiner als von': mit(3, { bis: 150, von: 160 }),
    'von unter 30': mit(1, { von: 29 }),
    'bis über 230': mit(5, { bis: 231 }),
    'keine ganze Zahl': mit(2, { von: 136.5 }),
    'sek negativ': mit(1, { sek: -1 }),
    'sek zu gross': mit(1, { sek: 86401 }),
    'alle sek 0': zonen([0, 0, 0, 0, 0]),
    'kein Objekt': ['erfunden', ...zonen().slice(1)],
  };
  for (const [fall, liste] of Object.entries(falsch)) assert.equal(zonenPruefen(liste), null, fall);
  // bis gleich von ist erlaubt, Zone 5 darf ein bis haben
  assert.equal(zonenPruefen(mit(2, { bis: 136 })).length, 5);
  assert.equal(zonenPruefen(mit(5, { bis: 200 }))[4].bis, 200);
});

test('coachPruefen: 1 bis 3 Absätze zu höchstens 400 Zeichen, sonst ganz weg', () => {
  assert.deepEqual(coachPruefen(['  Erfunden.  ']), ['Erfunden.']);
  assert.deepEqual(coachPruefen(['a', 'b', 'c']), ['a', 'b', 'c']);
  assert.equal(coachPruefen(['a', 'b', 'c', 'd']), null);
  assert.equal(coachPruefen([]), null);
  assert.equal(coachPruefen(['a', '']), null);
  assert.equal(coachPruefen(['a', 7]), null);
  assert.equal(coachPruefen('Erfunden'), null);
  assert.deepEqual(coachPruefen(['é'.repeat(400)]), ['é'.repeat(400)]);
  assert.equal(coachPruefen(['a'.repeat(401)]), null);
});

test('Kriterium 3: 374 s/km «6:14», 3005 s «50 min», 3590 s «1:00 h», 8026 m «8,0 km»', () => {
  const anzeige = auswertungAnzeigeBestimmen({ auswertung: ok({ paceSek: 374, dauerSek: 3005, distanzM: 8026 }) });
  assert.deepEqual(anzeige.zahlen.map((z) => `${z.gross} ${z.klein}`), ['50 min', '8,0 km', '6:14 /km', '152 bpm Puls']);
  assert.equal(auswertungDauerText(3005), `50${NB}min`);
  assert.equal(auswertungDauerText(3590), `1:00${NB}h`);
  assert.equal(distanzKmText(8026), '8,0');
});

test('Dauer: ganze Minuten, ab 60 «1:12 h», nie «0 min»', () => {
  assert.deepEqual(dauerTeile(4320), { zahl: '1:12', einheit: 'h' });
  assert.deepEqual(dauerTeile(3569), { zahl: '59', einheit: 'min' });
  assert.deepEqual(dauerTeile(36000), { zahl: '10:00', einheit: 'h' });
  assert.deepEqual(dauerTeile(89), { zahl: '1', einheit: 'min' });
  assert.deepEqual(dauerTeile(1), { zahl: '1', einheit: 'min' }, 'eigene Auslegung: unter 30 s «1 min»');
  assert.deepEqual(dauerTeile(29), { zahl: '1', einheit: 'min' });
});

test('Distanz: eine Nachkommastelle, rundet es auf 0,0, fehlt sie', () => {
  assert.equal(distanzKmText(12400), '12,4');
  assert.equal(distanzKmText(100000), '100,0');
  assert.equal(distanzKmText(50), '0,1');
  assert.equal(distanzKmText(49), null);
  assert.equal(distanzKmText(0), null);
  assert.equal(distanzKmText(null), null);
});

test('Zonen: Zeit «28:00 min», auch über einer Stunde «75:00 min», Bereich «132–166» und «ab 181»', () => {
  assert.equal(zonenZeitText(1680), `28:00${NB}min`);
  assert.equal(zonenZeitText(4500), `75:00${NB}min`);
  assert.equal(zonenZeitText(0), null);
  assert.equal(zonenBereichText({ von: 132, bis: 166 }), `132${BIS}166`);
  assert.equal(zonenBereichText({ von: 181, bis: null }), `ab${NB}181`);
});

test('Anzeige: Zonen mit Zone 5 oben, Anteil an der Zeit, ohne Zeit «–» und leerer Balken', () => {
  const { zonen: zeilen } = auswertungAnzeigeBestimmen({ auswertung: ok({ zonen: zonen([480, 1080, 2520, 600, 0]) }) });
  assert.deepEqual(zeilen.map((z) => z.name), [5, 4, 3, 2, 1].map((n) => `Zone${NB}${n}`));
  assert.deepEqual(zeilen[0], { name: `Zone${NB}5`, bereich: `ab${NB}181`, zeit: ZONE_OHNE_ZEIT, ohneZeit: true, anteil: 0 });
  assert.deepEqual(zeilen.map((z) => z.anteil), [0, 12.8, 53.8, 23.1, 10.3]);
  assert.equal(zeilen[2].zeit, `42:00${NB}min`);
  assert.equal(auswertungAnzeigeBestimmen({ auswertung: ok({ zonen: undefined }) }).zonen, null);
});

test('Anzeige: Zahlen nur, wenn da; Pace nur bei «lauf» und mit Distanz; nie 0 (Kriterium 2)', () => {
  const zahlen = (mehr) => auswertungAnzeigeBestimmen({ auswertung: ok(mehr) }).zahlen.map((z) => z.klein);
  assert.deepEqual(zahlen({}), ['h', 'km', '/km', 'bpm Puls']);
  assert.deepEqual(zahlen({ art: 'kraft' }), ['h', 'km', 'bpm Puls'], 'keine Pace ohne art lauf');
  assert.deepEqual(zahlen({ art: undefined }), ['h', 'km', 'bpm Puls']);
  assert.deepEqual(zahlen({ distanzM: undefined }), ['h', 'bpm Puls'], 'ohne Distanz nur Dauer und Puls');
  assert.deepEqual(zahlen({ distanzM: 30 }), ['h', 'bpm Puls'], 'Distanz rundet auf 0,0');
  assert.deepEqual(zahlen({ paceSek: undefined }), ['h', 'km', 'bpm Puls']);
  assert.deepEqual(zahlen({ puls: undefined }), ['h', 'km', '/km']);
  assert.deepEqual(zahlen({ distanzM: undefined, puls: { schnitt: 300 } }), ['h']);
  const alle = auswertungAnzeigeBestimmen({ auswertung: ok({ dauerSek: 20, art: 'kraft', distanzM: 20, puls: {} }) }).zahlen;
  assert.deepEqual(alle.map((z) => z.gross), ['1'], 'nie 0');
  assert.deepEqual(auswertungAnzeigeBestimmen({ auswertung: ok() }).zahlen.map((z) => z.vorlesen),
    ['Dauer 1:18 h', 'Distanz 12,4 km', 'Pace 6:14 pro km', 'Puls im Schnitt 152 bpm']);
});

test('Anzeige: Titel, Ort und «geplant waren», bei Ausweichtraining ohne «geplant waren»', () => {
  const einheit = { titel: 'Erfundener Plan-Titel', dauerMin: 75 };
  const anzeige = (mehr, opt = {}) => auswertungAnzeigeBestimmen({ auswertung: ok(mehr), einheit, ...opt });
  assert.equal(anzeige({}).titel, 'Erfundener Lauf');
  assert.equal(anzeige({ titel: '' }).titel, 'Erfundener Plan-Titel');
  assert.deepEqual(anzeige({}).ortGeplant, ['Erfundenes Dorf', `geplant waren 1:15${NB}h`]);
  assert.deepEqual(anzeige({ ort: undefined }, { einheit: { dauerMin: 45 } }).ortGeplant, [`geplant waren 45${NB}min`]);
  assert.deepEqual(anzeige({}, { einheit: { titel: 'x' } }).ortGeplant, ['Erfundenes Dorf'], 'ohne Dauer im Plan');
  assert.deepEqual(anzeige({}, { bestehend: { ausweich: true } }).ortGeplant, ['Erfundenes Dorf']);
  assert.deepEqual(anzeige({}, { bestehend: { ausweich: false } }).ortGeplant, ['Erfundenes Dorf', `geplant waren 1:15${NB}h`]);
});

test('Anzeige: «geplant waren» fällt weg, solange unklar ist, ob das Ausweichtraining gemacht wurde', () => {
  const kurs = { titel: 'Erfundener Kurs', dauerMin: 60, ausweich: { titel: 'Erfundenes Ausweichtraining', dauerMin: 55 } };
  const geplant = (bestehend) => auswertungAnzeigeBestimmen({ auswertung: ok({ ort: undefined }), einheit: kurs, bestehend }).ortGeplant;
  assert.deepEqual(geplant(null), [], 'ohne Feedback unbekannt');
  assert.deepEqual(geplant({ ausweich: false }), [`geplant waren 1:00${NB}h`]);
  assert.deepEqual(geplant({ ausweich: true }), []);
});

test('Anzeige: Coach mit Herkunft nur bei quelle «garmin», mit dem Datum des Trainings', () => {
  const coach = (mehr) => auswertungAnzeigeBestimmen({ auswertung: ok(mehr) }).coach;
  assert.deepEqual(coach({}), {
    absaetze: ['Erfundener Absatz eins.', 'Erfundener Absatz zwei.'],
    herkunft: 'Aus deinen Garmin-Daten vom 28. Dezember',
  });
  assert.equal(coach({ quelle: 'erfunden' }).herkunft, null);
  assert.equal(coach({ quelle: undefined }).herkunft, null);
  assert.equal(coach({ coach: undefined }), null);
  // Text bleibt Text: Die Anzeige setzt ihn mit textContent
  assert.deepEqual(coach({ coach: ['<b>Erfunden</b>'] }).absaetze, ['<b>Erfunden</b>']);
});

test('auswertungMoeglich: nicht bei Ruhe, kommenden Tagen, ungültiger oder doppelter id', () => {
  const einheit = { id: ID, art: 'lauf' };
  const moeglich = (mehr) => auswertungMoeglich({ einheit, tagIso: DATUM, heuteIso: '2026-12-31', ...mehr });
  assert.equal(moeglich({}), SCHLUESSEL);
  assert.equal(moeglich({ tagIso: '2026-12-31' }), `auswertung/2026-12-31_${ID}`, 'heute ja');
  assert.equal(moeglich({ tagIso: '2027-01-01' }), null, 'kommender Tag');
  assert.equal(moeglich({ einheit: { id: ID, art: 'ruhe' } }), null);
  assert.equal(moeglich({ einheit: { id: 'Erfunden', art: 'lauf' } }), null);
  assert.equal(moeglich({ einheit: { art: 'lauf' } }), null);
  assert.equal(moeglich({ doppelt: new Set([ID]) }), null);
  assert.equal(moeglich({ einheit: null }), null);
});

test('auswertungFuerEinheit: nur aus geladenen, gültigen Dokumenten mit passendem Schlüssel', () => {
  const einheit = { id: ID, art: 'lauf' };
  const finden = (stand, mehr = {}) => auswertungFuerEinheit({ einheit, tagIso: DATUM, heuteIso: '2026-12-31', stand, ...mehr });
  const da = (daten) => ({ zustand: 'da', daten });
  assert.equal(finden(da([{ schluessel: SCHLUESSEL, daten: dokument() }])).titel, 'Erfundener Lauf');
  assert.equal(finden({ zustand: 'laden' }), null);
  assert.equal(finden({ zustand: 'fehler' }), null);
  assert.equal(finden(da([])), null);
  assert.equal(finden(da([{ schluessel: SCHLUESSEL, daten: dokument({ schema: 2 }) }])), null, 'zu neu');
  assert.equal(finden(da([{ schluessel: SCHLUESSEL, daten: dokument({ dauerSek: 0 }) }])), null, 'unlesbar');
  assert.equal(finden(da([{ schluessel: SCHLUESSEL, daten: dokument() }]), { doppelt: new Set([ID]) }), null);
  assert.equal(finden(da([{ schluessel: SCHLUESSEL, daten: dokument() }]), { tagIso: '2027-01-02', heuteIso: '2027-01-01' }), null);
  assert.equal(finden(da([{ schluessel: 'auswertung/2026-12-28_erfunden-anders', daten: dokument() }])), null);
});

test('auswertungLadefehlerZeigen: nur bei Fehler und nur, wenn eine Einheit eine Auswertung haben könnte', () => {
  const zeigen = (mehr) => auswertungLadefehlerZeigen({
    einheiten: [{ id: ID, art: 'lauf' }], tagIso: DATUM, heuteIso: '2026-12-31', stand: { zustand: 'fehler' }, ...mehr,
  });
  assert.equal(zeigen({}), true);
  assert.equal(zeigen({ stand: { zustand: 'laden' } }), false, 'beim Laden kein Hinweis');
  assert.equal(zeigen({ stand: { zustand: 'da', daten: [] } }), false);
  assert.equal(zeigen({ tagIso: '2027-01-01' }), false, 'kommender Tag');
  assert.equal(zeigen({ einheiten: [{ id: ID, art: 'ruhe' }] }), false);
  assert.equal(zeigen({ einheiten: [] }), false);
});

test('erledigtBestimmen: Rückmeldung vor Auswertung vor «erledigt» aus dem Plan', () => {
  // Rückmeldung und Auswertung: die Rückmeldung zählt, «Anstrengung 7 von 10» bleibt
  assert.deepEqual(erledigtBestimmen({ ausweich: false, anstrengung: 7 }, true), { wort: 'Erledigt', ruhig: ['Anstrengung 7 von 10'] });
  // Nur Rückmeldung: wie in Spec 006
  assert.deepEqual(erledigtBestimmen({ ausweich: false, anstrengung: 7 }, false), { wort: 'Erledigt', ruhig: ['Anstrengung 7 von 10'] });
  // Nur Auswertung: «Erledigt», auch wenn der Plan «erledigt: false» sagt (der Plan entscheidet nur bei null)
  assert.deepEqual(erledigtBestimmen(null, true), { wort: 'Erledigt', ruhig: [] });
  // Keins von beiden: der Plan entscheidet
  assert.equal(erledigtBestimmen(null, false), null);
  assert.equal(erledigtBestimmen(null), null);
});
