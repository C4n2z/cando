// Tests der Formular-Regeln für das Feedback (Spec 006, Abschnitte 1 und 4). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ERGEBNIS_FEHLT, FEEDBACK_AENDERN, FEEDBACK_GEBEN, GESPERRT_FEHLER, GESPERRT_LADEN, GESPERRT_ZU_NEU, KOMMA_FEHLER,
  doppelteIds, ergebnisFehlt, ergebnisWahl, erledigtBestimmen, feedbackKnopfBestimmen, formularQuelleBestimmen,
  formularStartwerte, gespeichertText, gleicherStand, kgFehlerText, kgSchritt, notizFehlerText, uebungWieGespeichert,
  gleichesGewicht, uebungenZumSpeichern, vorschlagZeigen, eingabenGeaendert, nachfrageSatz, NACHFRAGE_FRAGE,
  gesprochenAnfuegen,
} from '../src/formular.js';
import { NBSP as NB } from '../src/format.js';
import { planPruefen } from '../src/plan.js';
import { KG_FEHLER, rueckmeldungErstellen } from '../src/rueckmeldung.js';
import { testdatenErstellen } from '../src/testdaten.js';
import { uebungenSammeln } from '../src/uebung.js';
import { gewichtVorschlagen, rueckmeldungenOrdnen, uebungVorschlagen } from '../src/vorschlag.js';

const HEUTE = '2026-12-31';
const GESTERN = '2026-12-30';
const JETZT = new Date('2026-12-31T18:30:00.000Z');

const druecken = (kg = null, extra = {}) => ({
  text: 'Erfundenes Drücken', uebung: 'erfunden-druecken', steigerung: 2.5, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg }, ...extra,
});
const tragen = (kg = 24) => ({ text: 'Erfundenes Tragen', uebung: 'erfunden-tragen', gewicht: { kg, anzahl: 2 } });

/** Eine erfundene Einheit, geprüft wie in der App. */
function einheit(ueberschreiben = {}, datum = HEUTE) {
  return planPruefen({
    schema: 1,
    einheiten: [{ id: 'erfunden-kraft', datum, art: 'kraft', titel: 'Erfundene Kraft', schritte: [druecken(), tragen()], ...ueberschreiben }],
  }, HEUTE).einheiten[0];
}

/** Ein erfundenes gespeichertes Dokument mit Schlüssel. */
function doc(datum, { id = 'erfunden-kraft', ...rest } = {}) {
  return {
    schluessel: `rueckmeldung/${datum}_${id}`,
    daten: { schema: 1, datum, einheitId: id, anstrengung: 7, schmerzen: false, notiz: '', uebungen: [], gespeichert: `${datum}T18:00:00.000Z`, ...rest },
  };
}
const da = (...docs) => ({ zustand: 'da', daten: docs });

test('ergebnisWahl: Texte für 6 bis 8, 8 bis 9 und ohne Spanne', () => {
  assert.deepEqual(ergebnisWahl(6, 8).map((e) => e.text), ['unter 6', '6 bis 7', 'alle Sätze 8']);
  assert.deepEqual(ergebnisWahl(8, 9).map((e) => e.text), ['unter 8', '8', 'alle Sätze 9']);
  assert.deepEqual(ergebnisWahl(6, 8).map((e) => e.wert), ['unten', 'mitte', 'oben']);
  assert.deepEqual(ergebnisWahl(null, null), [{ wert: 'nicht', text: 'nicht geschafft' }, { wert: 'geschafft', text: 'geschafft' }]);
  assert.deepEqual(ergebnisWahl(5, null).map((e) => e.wert), ['nicht', 'geschafft']);
});

test('feedbackKnopfBestimmen: Knopf heute und an vergangenen Tagen, nie an kommenden, bei Ruhe oder ohne gültige id', () => {
  const stand = da();
  assert.equal(feedbackKnopfBestimmen({ einheit: einheit(), tagIso: HEUTE, heuteIso: HEUTE, stand }).text, FEEDBACK_GEBEN);
  assert.equal(feedbackKnopfBestimmen({ einheit: einheit({}, GESTERN), tagIso: GESTERN, heuteIso: HEUTE, stand }).text, FEEDBACK_GEBEN);
  assert.equal(feedbackKnopfBestimmen({ einheit: einheit(), tagIso: HEUTE, heuteIso: GESTERN, stand }), null, 'kommender Tag');
  assert.equal(feedbackKnopfBestimmen({ einheit: einheit({ art: 'ruhe' }), tagIso: HEUTE, heuteIso: HEUTE, stand }), null);
  for (const id of ['Erfunden', 'erfunden kraft', '', 'x'.repeat(41)]) {
    assert.equal(feedbackKnopfBestimmen({ einheit: einheit({ id }), tagIso: HEUTE, heuteIso: HEUTE, stand }), null, id);
  }
  assert.equal(feedbackKnopfBestimmen({
    einheit: einheit(), tagIso: HEUTE, heuteIso: HEUTE, stand, doppelt: new Set(['erfunden-kraft']),
  }), null, 'gleiche id zweimal am Tag');
});

test('doppelteIds: nur ids, die am Tag mehrmals vorkommen', () => {
  assert.deepEqual([...doppelteIds([{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'X' }, { id: 'X' }])], ['a']);
  assert.deepEqual([...doppelteIds(null)], []);
});

test('feedbackKnopfBestimmen: gesperrt beim Laden, nach Ladefehler und bei höherem schema', () => {
  const knopf = (stand) => feedbackKnopfBestimmen({ einheit: einheit(), tagIso: HEUTE, heuteIso: HEUTE, stand });
  assert.equal(knopf({ zustand: 'laden' }).gesperrt, GESPERRT_LADEN);
  assert.equal(knopf({ zustand: 'fehler' }).gesperrt, GESPERRT_FEHLER);
  assert.equal(knopf(undefined).gesperrt, GESPERRT_FEHLER);
  const zuNeu = knopf(da({ ...doc(HEUTE), daten: { ...doc(HEUTE).daten, schema: 2 } }));
  assert.equal(zuNeu.gesperrt, GESPERRT_ZU_NEU);
  assert.equal(zuNeu.text, FEEDBACK_AENDERN);
  assert.equal(knopf(da()).gesperrt, null);
  assert.equal(knopf(da()).schluessel, 'rueckmeldung/2026-12-31_erfunden-kraft');
});

test('feedbackKnopfBestimmen: «Feedback ändern» mit der bestehenden Rückmeldung, Unlesbares zählt wie keine', () => {
  const knopf = (stand) => feedbackKnopfBestimmen({ einheit: einheit(), tagIso: HEUTE, heuteIso: HEUTE, stand });
  const mit = knopf(da(doc(GESTERN), doc(HEUTE, { anstrengung: 8 })));
  assert.equal(mit.text, FEEDBACK_AENDERN);
  assert.equal(mit.bestehend.anstrengung, 8);
  assert.equal(knopf(da({ schluessel: 'rueckmeldung/2026-12-31_erfunden-kraft', daten: 'kaputt' })).text, FEEDBACK_GEBEN);
  assert.equal(knopf(da(doc(HEUTE, { einheitId: 'erfunden-anders' }))).text, FEEDBACK_GEBEN, 'Schlüssel passt nicht zum Inhalt');
});

test('erledigtBestimmen: «Erledigt» mit Anstrengung, beim Ausweichtraining mit «Ausweichtraining»', () => {
  assert.equal(erledigtBestimmen(null), null);
  assert.deepEqual(erledigtBestimmen({ ausweich: false, anstrengung: 7 }), { wort: 'Erledigt', ruhig: ['Anstrengung 7 von 10'] });
  assert.deepEqual(erledigtBestimmen({ ausweich: true, anstrengung: null }), { wort: 'Erledigt', ruhig: ['Ausweichtraining'] });
});

test('formularQuelleBestimmen: bestehende Rückmeldung entscheidet, sonst die Wahl, ohne Ausweichtraining der Kurs', () => {
  const kurs = einheit({ art: 'kurs', ausweich: { titel: 'Erfundenes Ausweichtraining', schritte: [tragen(20)] } });
  assert.deepEqual(formularQuelleBestimmen({ einheit: kurs, bestehend: { ausweich: true }, gewaehlt: false }),
    { ausweich: true, quelle: kurs.ausweich });
  assert.equal(formularQuelleBestimmen({ einheit: kurs, bestehend: { ausweich: false }, gewaehlt: true }).ausweich, false);
  assert.equal(formularQuelleBestimmen({ einheit: kurs, gewaehlt: true }).ausweich, true);
  assert.deepEqual(formularQuelleBestimmen({ einheit: kurs, gewaehlt: false }), { ausweich: false, quelle: kurs });
  const ohne = einheit();
  assert.deepEqual(formularQuelleBestimmen({ einheit: ohne, bestehend: { ausweich: true }, gewaehlt: true }), { ausweich: false, quelle: ohne });
});

test('formularStartwerte: leer ohne Rückmeldung, Plan-Gewicht vorausgefüllt, nie ein Ergebnis (Kriterium 4)', () => {
  const e = einheit({ schritte: [druecken(50), tragen(24)] });
  const { eingaben, zeilen } = formularStartwerte({ quelle: e, liste: [], datum: HEUTE });
  assert.deepEqual(eingaben, {
    anstrengung: null,
    schmerzen: false,
    notiz: '',
    gewichte: { 'erfunden-druecken': { kgText: '50', ergebnis: null }, 'erfunden-tragen': { kgText: '24', ergebnis: null } },
  });
  assert.deepEqual(zeilen.map((z) => z.herkunft), ['plan', 'plan']);
  assert.deepEqual(zeilen.map((z) => z.proHand), [false, true]);
  assert.equal(zeilen[0].gruppe, 'Wiederholungen im schwächsten Satz, Erfundenes Drücken');
  assert.equal(zeilen[1].gruppe, 'Geschafft?, Erfundenes Tragen');
  // Unverändert gespeichert: nur die Anstrengung kommt dazu, keine Übung zählt als gemacht
  const erstellt = rueckmeldungErstellen({ einheit: e, eingaben: { ...eingaben, anstrengung: 6 }, jetzt: JETZT });
  assert.equal(erstellt.ok, true);
  assert.deepEqual(erstellt.dokument.uebungen, []);
});

test('formularStartwerte: Plan vor Vorschlag, Vorschlag nur bei kg null, sonst leer und nie «0»', () => {
  const liste = rueckmeldungenOrdnen([doc('2026-12-24', {
    uebungen: [{ uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 50, von: 6, bis: 8, ergebnis: 'oben' }],
  })]);
  const mitPlan = formularStartwerte({ quelle: einheit({ schritte: [druecken(47.5)] }), liste, datum: HEUTE });
  assert.equal(mitPlan.eingaben.gewichte['erfunden-druecken'].kgText, '47,5');
  assert.equal(mitPlan.zeilen[0].herkunft, 'plan');
  assert.equal(mitPlan.zeilen[0].grund, null);

  const ohnePlan = formularStartwerte({ quelle: einheit({ schritte: [druecken(null)] }), liste, datum: HEUTE });
  assert.equal(ohnePlan.eingaben.gewichte['erfunden-druecken'].kgText, '52,5');
  assert.equal(ohnePlan.eingaben.gewichte['erfunden-druecken'].ergebnis, null);
  assert.equal(ohnePlan.zeilen[0].herkunft, 'vorschlag');
  assert.equal(ohnePlan.zeilen[0].grund, `Letztes Mal 50${NB}kg, alle Sätze 8. Darum 2,5${NB}kg mehr.`);

  const leer = formularStartwerte({ quelle: einheit({ schritte: [druecken(null)] }), liste: [], datum: HEUTE });
  assert.equal(leer.eingaben.gewichte['erfunden-druecken'].kgText, '');
  assert.equal(leer.zeilen[0].herkunft, null);

  // Andere Anzahl Gewichte: kein Vorschlag, das Feld bleibt leer
  const zwei = formularStartwerte({ quelle: einheit({ schritte: [druecken(null, { gewicht: { kg: null, anzahl: 2 } })] }), liste, datum: HEUTE });
  assert.equal(zwei.eingaben.gewichte['erfunden-druecken'].kgText, '');
  for (const start of [mitPlan, ohnePlan, leer, zwei]) {
    assert.ok(!Object.values(start.eingaben.gewichte).some((g) => g.kgText === '0'));
  }
});

test('formularStartwerte: «Feedback ändern» öffnet ausgefüllt, Schmerzen an, unpassendes Ergebnis bleibt leer', () => {
  const bestehend = {
    anstrengung: 8,
    schmerzen: true,
    notiz: 'Erfundene Notiz',
    ausweich: false,
    uebungen: [
      { uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 52.5, von: 6, bis: 8, ergebnis: 'mitte' },
      { uebung: 'erfunden-tragen', name: 'Erfundenes Tragen', kg: 26, anzahl: 2, von: null, bis: null, ergebnis: 'oben' },
    ],
  };
  const { eingaben, zeilen } = formularStartwerte({ quelle: einheit({ schritte: [druecken(50), tragen(24)] }), bestehend, liste: [], datum: HEUTE });
  assert.equal(eingaben.anstrengung, 8);
  assert.equal(eingaben.schmerzen, true);
  assert.equal(eingaben.notiz, 'Erfundene Notiz');
  assert.deepEqual(eingaben.gewichte['erfunden-druecken'], { kgText: '52,5', ergebnis: 'mitte' });
  assert.deepEqual(eingaben.gewichte['erfunden-tragen'], { kgText: '26', ergebnis: null }, '«oben» passt nicht ohne Spanne');
  assert.deepEqual(zeilen.map((z) => z.herkunft), ['rueckmeldung', 'rueckmeldung']);
});

test('formularStartwerte: gespeichertes «geschafft» ohne Spanne mit gleicher Anzahl kommt wieder', () => {
  const gespeichert = doc(HEUTE, {
    uebungen: [{ uebung: 'erfunden-tragen', name: 'Erfundenes Tragen', kg: 26, anzahl: 2, ergebnis: 'geschafft' }],
  });
  // Wie in der App: Die gespeicherte Rückmeldung kommt geprüft aus feedbackKnopfBestimmen
  const { bestehend } = feedbackKnopfBestimmen({ einheit: einheit(), tagIso: HEUTE, heuteIso: HEUTE, stand: da(gespeichert) });
  const { eingaben, zeilen } = formularStartwerte({ quelle: einheit({ schritte: [tragen(24)] }), bestehend, liste: [], datum: HEUTE });
  assert.deepEqual(eingaben.gewichte['erfunden-tragen'], { kgText: '26', ergebnis: 'geschafft' });
  assert.equal(zeilen[0].herkunft, 'rueckmeldung');
});

test('formularStartwerte: geänderte Spanne oder Anzahl überträgt kein altes Ergebnis', () => {
  const bestehend = {
    anstrengung: 7,
    schmerzen: false,
    notiz: '',
    ausweich: false,
    uebungen: [
      { uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 50, von: 6, bis: 8, ergebnis: 'oben' },
      { uebung: 'erfunden-tragen', name: 'Erfundenes Tragen', kg: 20, von: null, bis: null, ergebnis: 'geschafft' },
    ],
  };
  // Heute 8 bis 10 statt 6 bis 8, Tragen mit zwei Gewichten statt einem
  const e = einheit({ schritte: [druecken(null, { wiederholungen: { von: 8, bis: 10 } }), tragen(24)] });
  const { eingaben, zeilen } = formularStartwerte({ quelle: e, bestehend, liste: [], datum: HEUTE });
  assert.deepEqual(eingaben.gewichte['erfunden-druecken'], { kgText: '50', ergebnis: null }, 'andere Spanne: kein Ergebnis');
  assert.deepEqual(eingaben.gewichte['erfunden-tragen'], { kgText: '24', ergebnis: null }, 'andere Anzahl: Plan statt Rückmeldung');
  assert.deepEqual(zeilen.map((z) => z.herkunft), ['rueckmeldung', 'plan']);
  const erstellt = rueckmeldungErstellen({ einheit: e, eingaben, jetzt: JETZT });
  assert.deepEqual(erstellt.dokument.uebungen, [], 'unverändert gespeichert zählt keine Übung');
});

test('formularStartwerte: ungültiges Plan-Gewicht wird nie vorausgefüllt, dann gilt der gekennzeichnete Vorschlag', () => {
  const liste = rueckmeldungenOrdnen([doc('2026-12-24', {
    uebungen: [{ uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 50, von: 6, bis: 8, ergebnis: 'mitte' }],
  })]);
  const start = formularStartwerte({ quelle: einheit({ schritte: [druecken(600)] }), liste, datum: HEUTE });
  assert.equal(start.eingaben.gewichte['erfunden-druecken'].kgText, '50');
  assert.equal(start.zeilen[0].herkunft, 'vorschlag');
  const leer = formularStartwerte({ quelle: einheit({ schritte: [druecken(600)] }), liste: [], datum: HEUTE });
  assert.equal(leer.eingaben.gewichte['erfunden-druecken'].kgText, '');
});

test('vorschlagZeigen: nur solange genau das vorgeschlagene Gewicht im Feld steht', () => {
  const liste = rueckmeldungenOrdnen([doc('2026-12-24', {
    uebungen: [{ uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 50, von: 6, bis: 8, ergebnis: 'oben' }],
  })]);
  const [zeile] = formularStartwerte({ quelle: einheit({ schritte: [druecken(null)] }), liste, datum: HEUTE }).zeilen;
  assert.deepEqual(vorschlagZeigen(zeile, '52,5'), { grund: zeile.grund });
  assert.deepEqual(vorschlagZeigen(zeile, '52.5'), { grund: zeile.grund }, 'Punkt statt Komma');
  assert.equal(vorschlagZeigen(zeile, kgSchritt('52,5', 2.5, 1)), null, 'nach «+»');
  assert.equal(vorschlagZeigen(zeile, kgSchritt('52,5', 2.5, -1)), null, 'nach «−»');
  assert.equal(vorschlagZeigen(zeile, '50'), null, 'anderer Wert getippt');
  assert.equal(vorschlagZeigen(zeile, ''), null);
  const [planZeile] = formularStartwerte({ quelle: einheit({ schritte: [druecken(50)] }), liste, datum: HEUTE }).zeilen;
  assert.equal(vorschlagZeigen(planZeile, '50'), null, 'Plan-Gewicht ist nie ein Vorschlag');
});

test('kgSchritt: Stufe steigerung oder 1 kg, nie unter 0,5, nie 0, nie über 500', () => {
  assert.equal(kgSchritt('50', 2.5, 1), '52,5');
  assert.equal(kgSchritt('50', 2.5, -1), '47,5');
  assert.equal(kgSchritt('50', null, 1), '51');
  assert.equal(kgSchritt('', 2.5, 1), '2,5', 'leer und «+»: eine Stufe');
  assert.equal(kgSchritt('', null, 1), '1');
  assert.equal(kgSchritt('', 2.5, -1), null, 'leer und «−»: nichts');
  assert.equal(kgSchritt('   ', 2.5, -1), null);
  assert.equal(kgSchritt('abc', 2.5, 1), null, 'ungültig: nichts');
  assert.equal(kgSchritt('50,25', 2.5, -1), null);
  assert.equal(kgSchritt('2', 2.5, -1), '0,5');
  assert.equal(kgSchritt('0,5', 2.5, -1), null);
  assert.equal(kgSchritt('499', 2.5, 1), '500');
  assert.equal(kgSchritt('500', 2.5, 1), null);
  assert.equal(kgSchritt('47', 2.5, 1), '49,5');
  for (const text of ['0,5', '1', '2', '250', '499,5', '500']) {
    for (const richtung of [-1, 1]) {
      const neu = kgSchritt(text, 20, richtung);
      if (neu === null) continue;
      const kg = Number(neu.replace(',', '.'));
      assert.ok(kg >= 0.5 && kg <= 500, `${text} ${richtung}: ${neu}`);
    }
  }
});

test('kgFehlerText: gültig null, «50,25» eigener Satz, sonst 0,5 bis 500 kg', () => {
  for (const gut of ['50', '50,5', '50.5', ' 0,5 ', '500 kg']) assert.equal(kgFehlerText(gut), null, gut);
  assert.equal(kgFehlerText('50,25'), KOMMA_FEHLER);
  assert.equal(kgFehlerText('50.255'), KOMMA_FEHLER);
  for (const schlecht of ['', '0', '0,4', '501', 'abc', '-5', undefined]) assert.equal(kgFehlerText(schlecht), KG_FEHLER, String(schlecht));
});

test('notizFehlerText: ab 2001 Zeichen, gezählt in Zeichen', () => {
  assert.equal(notizFehlerText('a'.repeat(2000)), null);
  assert.equal(notizFehlerText('a'.repeat(2040)), '40 Zeichen zu viel. Kürze die Notiz.');
  assert.equal(notizFehlerText('😀'.repeat(2000)), null, 'ein Emoji ist ein Zeichen');
  assert.equal(notizFehlerText('😀'.repeat(2001)), '1 Zeichen zu viel. Kürze die Notiz.');
  assert.equal(notizFehlerText(undefined), null);
});

test('gleicherStand: gleich bis auf «gespeichert»', () => {
  const a = { schema: 1, anstrengung: 7, gespeichert: '2026-12-31T18:00:00.000Z' };
  assert.equal(gleicherStand(a, { ...a, gespeichert: '2026-12-31T18:05:00.000Z' }), true);
  assert.equal(gleicherStand(a, { ...a, anstrengung: 8 }), false);
  assert.equal(gleicherStand(a, null), false);
});

test('uebungVorschlagen: gleich wie gewichtVorschlagen für den letzten Schritt der Übung, auch am selben Tag', () => {
  const schritte = [druecken(null, { wiederholungen: { von: 8, bis: 10 } }), druecken(null)];
  const [gesammelt] = uebungenSammeln(schritte);
  const faelle = {
    'Rückmeldung vorher': [doc('2026-12-24', { uebungen: [{ uebung: 'erfunden-druecken', name: 'x', kg: 50, von: 6, bis: 8, ergebnis: 'oben' }] })],
    'Rückmeldung am selben Tag zählt nicht': [doc(HEUTE, { uebungen: [{ uebung: 'erfunden-druecken', name: 'x', kg: 60, von: 6, bis: 8, ergebnis: 'oben' }] })],
    'Schmerzen am selben Tag zählen': [
      doc('2026-12-24', { uebungen: [{ uebung: 'erfunden-druecken', name: 'x', kg: 50, von: 6, bis: 8, ergebnis: 'oben' }] }),
      doc(HEUTE, { id: 'erfunden-morgen', schmerzen: true }),
    ],
  };
  for (const [fall, docs] of Object.entries(faelle)) {
    const liste = rueckmeldungenOrdnen(docs);
    assert.deepEqual(
      uebungVorschlagen({ uebung: gesammelt, einheitDatum: HEUTE, liste }),
      gewichtVorschlagen({ schritt: schritte[1], einheitDatum: HEUTE, liste }),
      fall,
    );
  }
  const liste = rueckmeldungenOrdnen(faelle['Schmerzen am selben Tag zählen']);
  assert.equal(uebungVorschlagen({ uebung: gesammelt, einheitDatum: HEUTE, liste }).kg, 50, 'nach Schmerzen nie mehr');
  assert.equal(uebungVorschlagen({ uebung: gesammelt, einheitDatum: HEUTE, liste: rueckmeldungenOrdnen(faelle['Rückmeldung am selben Tag zählt nicht']) }), null);
  assert.equal(uebungVorschlagen({ uebung: null, einheitDatum: HEUTE, liste: [] }), null);
});

// Spec 006, Teil 6-4b2: gespeicherte Übungen beim Ändern und Testfall für das Formular
test('formularStartwerte: «gespeichert» nur, wenn die gespeicherte Übung nicht genau abgebildet wird', () => {
  const bestehend = {
    anstrengung: 7,
    schmerzen: false,
    notiz: '',
    ausweich: false,
    uebungen: [
      { uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 50, von: 6, bis: 8, anzahl: null, ergebnis: 'oben' },
      { uebung: 'erfunden-tragen', name: 'Erfundenes Tragen', kg: 20, von: null, bis: null, anzahl: null, ergebnis: 'geschafft' },
    ],
  };
  const gleich = formularStartwerte({ quelle: einheit({ schritte: [druecken(null)] }), bestehend, liste: [], datum: HEUTE });
  assert.equal(gleich.zeilen[0].gespeichert, null, 'gleiche Spanne: das Ergebnis steht im Formular');
  const anders = formularStartwerte({
    quelle: einheit({ schritte: [druecken(null, { wiederholungen: { von: 8, bis: 10 } }), tragen(24)] }), bestehend, liste: [], datum: HEUTE,
  });
  assert.equal(anders.zeilen[0].gespeichert, bestehend.uebungen[0], 'andere Spanne');
  assert.equal(anders.zeilen[1].gespeichert, bestehend.uebungen[1], 'andere Anzahl');
  const ohne = formularStartwerte({ quelle: einheit({ schritte: [druecken(null)] }), liste: [], datum: HEUTE });
  assert.equal(ohne.zeilen[0].gespeichert, null, 'ohne Rückmeldung');
});

test('gespeichertText: kg, pro Hand und Wiederholungen', () => {
  assert.equal(gespeichertText({ kg: 50, von: 6, bis: 8 }), `Gespeichert: 50${NB}kg mit 6 bis 8 Wiederholungen.`);
  assert.equal(gespeichertText({ kg: 20, anzahl: 2, von: null, bis: null }), `Gespeichert: 20${NB}kg pro Hand.`);
  assert.equal(gespeichertText({ kg: 102.5, von: 5 }), `Gespeichert: 102,5${NB}kg mit 5 Wiederholungen.`);
  assert.equal(gespeichertText({ kg: 32 }), `Gespeichert: 32${NB}kg.`);
  assert.equal(gespeichertText(null), null);
  assert.equal(gespeichertText({ kg: '32' }), null);
});

test('uebungWieGespeichert: anzahl, von und bis nur, wenn bekannt', () => {
  assert.deepEqual(
    uebungWieGespeichert({ uebung: 'a', name: 'A', kg: 20, anzahl: null, von: null, bis: null, ergebnis: 'geschafft' }),
    { uebung: 'a', name: 'A', kg: 20, ergebnis: 'geschafft' },
  );
  assert.deepEqual(
    uebungWieGespeichert({ uebung: 'b', name: 'B', kg: 50, anzahl: 2, von: 6, bis: 8, ergebnis: 'oben' }),
    { uebung: 'b', name: 'B', kg: 50, anzahl: 2, von: 6, bis: 8, ergebnis: 'oben' },
  );
});

test('uebungenZumSpeichern: Ergebnis ersetzt, ohne Ergebnis bleibt nur «gespeichert», Fehlendes geht mit', () => {
  const alt = (uebung, kg) => ({ uebung, name: uebung, kg, anzahl: null, von: null, bis: null, ergebnis: 'geschafft' });
  const zeilen = [
    { uebung: 'neu', gespeichert: alt('neu', 10) },
    { uebung: 'behalten', gespeichert: alt('behalten', 20) },
    { uebung: 'abgewaehlt', gespeichert: null },
  ];
  const gewichte = { neu: { kgText: '12', ergebnis: 'geschafft' }, behalten: { kgText: '20', ergebnis: null }, abgewaehlt: { kgText: '30', ergebnis: null } };
  const erstellt = [{ uebung: 'neu', name: 'neu', kg: 12, ergebnis: 'geschafft' }];
  const bestehend = { uebungen: [alt('neu', 10), alt('behalten', 20), alt('abgewaehlt', 30), alt('weg', 40)] };
  assert.deepEqual(uebungenZumSpeichern({ zeilen, gewichte, erstellt, bestehend }), [
    { uebung: 'neu', name: 'neu', kg: 12, ergebnis: 'geschafft' },
    { uebung: 'behalten', name: 'behalten', kg: 20, ergebnis: 'geschafft' },
    { uebung: 'weg', name: 'weg', kg: 40, ergebnis: 'geschafft' },
  ]);
  assert.deepEqual(uebungenZumSpeichern({ zeilen: [], gewichte: {}, erstellt: [] }), [], 'ohne bestehende Rückmeldung');
});

test('Testfall «kraft-vorschlag»: sechs Zeilen (mit dem Rahmen KOMBI) mit genau den beschriebenen Gewichten, Herkünften und Gründen', () => {
  const daten = testdatenErstellen(HEUTE, 'kraft-vorschlag');
  const dienstag = planPruefen(daten.plan, HEUTE).einheiten.find((e) => e.id === 'erfunden-ganzkoerper');
  assert.equal(dienstag.datum, '2026-12-29');
  const { zeilen, eingaben } = formularStartwerte({ quelle: dienstag, liste: rueckmeldungenOrdnen(daten.rueckmeldungen), datum: dienstag.datum });
  assert.deepEqual(zeilen.map((z) => [z.name, z.startKgText, z.herkunft, z.grund, z.proHand]), [
    ['Kreuzheben', '102,5', 'plan', null, false],
    ['Bankdrücken', '52,5', 'vorschlag', `Letztes Mal 50${NB}kg, alle Sätze 8. Darum 2,5${NB}kg mehr.`, false],
    ['Rudern am Kabel', '40', 'vorschlag', `Letztes Mal 40${NB}kg, 8 bis 9 Wiederholungen. Darum gleich viel.`, false],
    ['Einarmiges Rudern mit Kurzhantel auf der Bank', '', null, null, false],
    ['Farmer’s Carry', '24', 'vorschlag', `Letztes Mal 24${NB}kg.`, true],
    ['Erfundene Kombi mit Kurzhantel', '20', 'vorschlag', `Letztes Mal 20${NB}kg.`, false],
  ]);
  assert.ok(Object.values(eingaben.gewichte).every((g) => g.ergebnis === null), 'nie ein Ergebnis vorausgewählt');
  // Ohne das frühere Feedback gibt es keinen Vorschlag
  const leer = testdatenErstellen(HEUTE, 'kraft-uebungen');
  const ohne = planPruefen(leer.plan, HEUTE).einheiten.find((e) => e.id === 'erfunden-ganzkoerper');
  const start = formularStartwerte({ quelle: ohne, liste: rueckmeldungenOrdnen(leer.rueckmeldungen), datum: ohne.datum });
  assert.deepEqual(start.zeilen.map((z) => z.startKgText), ['102,5', '', '', '', '']);
});

// Gewichts-Regel von Can (nach 6-4c2). Alle Gewichte sind erfunden.
test('gleichesGewicht: «50», «50,0», «50.0» und «50 kg» sind gleich, sonst nur gleicher Text', () => {
  for (const text of ['50', '50,0', '50.0', '50 kg', ' 50 ']) assert.equal(gleichesGewicht(text, '50'), true, text);
  assert.equal(gleichesGewicht('52,5', '52.5'), true);
  assert.equal(gleichesGewicht('50,5', '50'), false);
  assert.equal(gleichesGewicht('', ''), true, 'beide leer');
  assert.equal(gleichesGewicht('abc', 'abc'), true, 'gleicher ungültiger Text');
  assert.equal(gleichesGewicht('abc', '50'), false);
  assert.equal(gleichesGewicht('50', ''), false);
});

test('ergebnisFehlt: nur geändertes Gewicht ohne Ergebnis; leer, unverändert oder mit Ergebnis nicht', () => {
  const zeile = { startKgText: '50' };
  assert.equal(ergebnisFehlt(zeile, { kgText: '52,5', ergebnis: null }), true, 'geändert');
  assert.equal(ergebnisFehlt(zeile, { kgText: 'abc', ergebnis: null }), true, 'ungültiger Text weicht auch ab');
  assert.equal(ergebnisFehlt(zeile, { kgText: '', ergebnis: null }), false, 'leer');
  assert.equal(ergebnisFehlt(zeile, { kgText: '  ', ergebnis: null }), false, 'nur Leerzeichen');
  assert.equal(ergebnisFehlt(zeile, { kgText: '50', ergebnis: null }), false, 'unverändert');
  assert.equal(ergebnisFehlt(zeile, { kgText: '50,0', ergebnis: null }), false, '«50,0» wie «50»');
  assert.equal(ergebnisFehlt(zeile, { kgText: '52,5', ergebnis: 'oben' }), false, 'mit Ergebnis');
  assert.equal(ergebnisFehlt({ startKgText: '' }, { kgText: '40', ergebnis: null }), true, 'ohne Vorausfüllung getippt');
  assert.equal(ergebnisFehlt(null, { kgText: '40', ergebnis: null }), false);
  assert.equal(ERGEBNIS_FEHLT, 'Tippe noch an, wie es ging, oder leere das Feld.');
});

// Spec 006, Teil 6-5b1: Nachfrage «Eingaben verwerfen?». Alle Werte sind erfunden.
const startEingaben = () => ({
  anstrengung: 6, schmerzen: false, notiz: 'Erfundene Notiz', gewichte: { 'erfunden-druecken': { kgText: '50', ergebnis: null } },
});
const startZeilen = [{ uebung: 'erfunden-druecken', startKgText: '50' }];

test('eingabenGeaendert: unverändert false, jede Eingabe einzeln true', () => {
  const geaendert = (aendern) => {
    const eingaben = startEingaben();
    aendern(eingaben);
    return eingabenGeaendert({ start: startEingaben(), eingaben, zeilen: startZeilen });
  };
  assert.equal(geaendert(() => {}), false, 'unverändert');
  assert.equal(geaendert((e) => { e.anstrengung = 7; }), true, 'Anstrengung');
  assert.equal(geaendert((e) => { e.anstrengung = null; }), true, 'Anstrengung abgewählt');
  assert.equal(geaendert((e) => { e.schmerzen = true; }), true, 'Schmerzen');
  assert.equal(geaendert((e) => { e.notiz = 'Erfundene Notiz, länger'; }), true, 'Notiz');
  assert.equal(geaendert((e) => { e.gewichte['erfunden-druecken'].ergebnis = 'oben'; }), true, 'Ergebnis');
  assert.equal(geaendert((e) => { e.gewichte['erfunden-druecken'].kgText = '52,5'; }), true, 'Gewicht ohne Ergebnis (ergebnisFehlt)');
  assert.equal(geaendert((e) => { e.gewichte['erfunden-druecken'].kgText = ''; }), true, 'Gewicht geleert');
});

test('eingabenGeaendert: «50,0» gilt wie «50»; zurück zum Startwert ist keine Änderung', () => {
  const eingaben = startEingaben();
  eingaben.gewichte['erfunden-druecken'].kgText = '50,0';
  assert.equal(eingabenGeaendert({ start: startEingaben(), eingaben, zeilen: startZeilen }), false);
  eingaben.anstrengung = 8;
  eingaben.anstrengung = 6;
  assert.equal(eingabenGeaendert({ start: startEingaben(), eingaben, zeilen: startZeilen }), false);
});

test('eingabenGeaendert: fehlende Werte gelten als geändert, wirft nie', () => {
  assert.equal(eingabenGeaendert({ start: startEingaben(), eingaben: null, zeilen: startZeilen }), true);
  const ohneGewicht = startEingaben();
  delete ohneGewicht.gewichte['erfunden-druecken'];
  assert.equal(eingabenGeaendert({ start: startEingaben(), eingaben: ohneGewicht, zeilen: startZeilen }), true);
});

test('nachfrageSatz: die drei Sätze von Can', () => {
  assert.equal(NACHFRAGE_FRAGE, 'Eingaben verwerfen?');
  assert.equal(nachfrageSatz({}), 'Deine Eingaben sind nicht gespeichert.');
  assert.equal(nachfrageSatz({ speichert: true }), 'Dein Feedback wird gerade gespeichert. Verwerfen schliesst nur das Formular.');
  assert.equal(nachfrageSatz({ speichert: true, geaendertSeitSenden: true }), 'Deine letzten Änderungen sind nicht gespeichert.');
  assert.equal(nachfrageSatz({ frueherGespeichert: true }), 'Deine letzten Änderungen sind nicht gespeichert.');
  assert.equal(nachfrageSatz({ speichert: true, frueherGespeichert: true }),
    'Dein Feedback wird gerade gespeichert. Verwerfen schliesst nur das Formular.', 'älterer Stand gespeichert, jetzt läuft genau dieser');
  assert.equal(nachfrageSatz({ speichert: true, geaendertSeitSenden: true, frueherGespeichert: true }),
    'Deine letzten Änderungen sind nicht gespeichert.');
});

test('gesprochenAnfuegen: Leerzeichen nach Getipptem oder beim ersten Stück, nie vor einem Satzzeichen', () => {
  // Der Fehler aus Spec 007: Getipptes ohne Leerraum am Ende klebte am Gesprochenen
  assert.equal(gesprochenAnfuegen('Getippt.', 'Es lief gut', true), ' Es lief gut');
  // Erstes Stück an einer vorausgefüllten Notiz (getipptSeither ist am Anfang wahr)
  assert.equal(gesprochenAnfuegen('Erfundene Notiz', 'mehr', true), ' mehr');
  // Nie vor einem Satzzeichen
  for (const zeichen of ['.', ',', '!', '?', ':', ';', '…', ')', '»']) {
    assert.equal(gesprochenAnfuegen('Getippt', `${zeichen} weiter`, true), `${zeichen} weiter`, zeichen);
  }
  // Zwischen zwei gesprochenen Stücken ohne Tippen fügt die App nichts ein
  assert.equal(gesprochenAnfuegen('Gesprochen', 'weiter', false), 'weiter');
  assert.equal(gesprochenAnfuegen('Gesprochen', ' weiter', false), ' weiter');
  // Hat das Stück schon ein Leerzeichen, kommt kein zweites dazu
  assert.equal(gesprochenAnfuegen('Getippt.', ' Es lief gut', true), ' Es lief gut');
  // Leere Notiz oder Leerraum am Ende: Leerzeichen am Anfang fällt weg
  assert.equal(gesprochenAnfuegen('', ' Erfunden', true), 'Erfunden');
  assert.equal(gesprochenAnfuegen('Zeile\n', ' Erfunden', true), 'Erfunden');
  assert.equal(gesprochenAnfuegen('Getippt ', 'Erfunden', true), 'Erfunden');
  assert.equal(gesprochenAnfuegen('Getippt', '', true), '');
});
