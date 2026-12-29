// Tests der Anzeige «Feedback» (Spec 006, Teil 6-4b1) mit der DOM-Nachbildung. Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feedbackKnopfBestimmen } from '../src/formular.js';
import {
  ANSTRENGUNG_FEHLER, FORMULAR_TITEL, FRUEHER_GESPEICHERT, GEWICHTE_ERKLAERUNG, SCHMERZEN_SATZ, SPEICHERN_FEHLER,
  formularErstellen,
} from '../src/formularansicht.js';
import { NBSP as NB } from '../src/format.js';
import { planPruefen } from '../src/plan.js';
import { rueckmeldungenOrdnen } from '../src/vorschlag.js';
import { dokumentErstellen } from './hilfen/mini-dom.js';

const HEUTE = '2026-12-31';
const JETZT = new Date('2026-12-31T17:00:00.000Z');
const SCHLUESSEL = `rueckmeldung/${HEUTE}_erfunden-kraft`;

/** Erfundene Einheit heute, mit Kraftübung (Gewicht aus dem Plan) und Ausweichtraining. */
function einheitErstellen({ wiederholungen = { von: 6, bis: 8 }, anzahl } = {}) {
  const plan = {
    schema: 1,
    einheiten: [{
      id: 'erfunden-kraft',
      datum: HEUTE,
      art: 'kraft',
      titel: 'Erfundene Kraft',
      schritte: [{
        text: 'Erfundenes Drücken', uebung: 'druecken', runden: 3, wiederholungen, gewicht: { kg: 50, anzahl }, steigerung: 2.5,
      }],
      ausweich: { titel: 'Erfundener Ersatz', schritte: [{ text: 'Erfundenes Rudern', uebung: 'rudern', gewicht: { kg: 30 } }] },
    }],
  };
  return planPruefen(plan, HEUTE).einheiten[0];
}

/** Gespeicherte erfundene Rückmeldung zur Einheit von heute. */
const gespeichert = (weiteres = {}) => ({
  schema: 1,
  datum: HEUTE,
  einheitId: 'erfunden-kraft',
  titel: 'Erfundene Kraft',
  art: 'kraft',
  ausweich: false,
  anstrengung: 6,
  schmerzen: false,
  notiz: 'Erfundene Notiz',
  uebungen: [{ uebung: 'druecken', name: 'Erfundenes Drücken', kg: 47.5, von: 6, bis: 8, ergebnis: 'mitte' }],
  gespeichert: '2026-12-31T08:00:00.000Z',
  ...weiteres,
});

/** Formular bauen. «daten»: gespeicherte Rückmeldungen. Gibt Karte, Aufrufe und Suchhilfen zurück. */
function bauen({ einheit = einheitErstellen(), daten = [], gewaehlt = false, liste = [], fenster = null } = {}) {
  const dok = dokumentErstellen([]);
  const knopf = feedbackKnopfBestimmen({ einheit, tagIso: HEUTE, heuteIso: HEUTE, stand: { zustand: 'da', daten } });
  const gespeichertListe = [];
  let abgebrochen = 0;
  let verworfen = 0;
  const formular = formularErstellen(dok, {
    fenster,
    verwerfen: () => { verworfen += 1; },
    einheit,
    knopf,
    gewaehlt,
    liste,
    jetzt: () => JETZT,
    speichern: (schluessel, dokument) => gespeichertListe.push({ schluessel, dokument }),
    abbrechen: () => { abgebrochen += 1; },
  });
  const karte = formular.element;
  const finden = (klasse) => karte.finden((e) => e.classList.contains(klasse));
  const knopfMit = (text) => karte.finden((e) => e.tagName === 'BUTTON' && e.textContent === text)[0];
  return {
    dok, karte, formular, finden, knopfMit, gespeichertListe, abgebrochen: () => abgebrochen, verworfen: () => verworfen,
    werte: () => finden('skala-wert'),
    schalter: () => finden('schalter')[0],
    notiz: () => finden('notiz')[0],
    speichern: () => knopfMit('Feedback speichern').click(),
  };
}

const tippen = (feld, text) => {
  feld.value = text;
  feld.ausloesen('input');
};

test('Karte: Überschrift, Name für Vorlesegeräte, Gruppe Anstrengung mit zehn Werten', () => {
  const f = bauen();
  assert.equal(f.karte.tagName, 'SECTION');
  assert.equal(f.karte.getAttribute('aria-label'), 'Feedback zu Erfundene Kraft');
  assert.equal(f.finden('formular-titel')[0].textContent, FORMULAR_TITEL);
  assert.equal(f.finden('formular-einheit')[0].textContent, 'Erfundene Kraft');
  const skala = f.finden('skala')[0];
  assert.equal(skala.getAttribute('role'), 'group');
  assert.equal(f.karte.finden((e) => e.id === skala.getAttribute('aria-labelledby'))[0].textContent, 'Anstrengung');
  assert.deepEqual(f.werte().map((w) => w.getAttribute('aria-label')), [
    '1 von 10, sehr leicht', '2 von 10', '3 von 10', '4 von 10', '5 von 10',
    '6 von 10', '7 von 10', '8 von 10', '9 von 10', '10 von 10, alles gegeben',
  ]);
  assert.ok(f.werte().every((w) => w.getAttribute('aria-pressed') === 'false'));
  assert.equal(f.finden('skala-enden')[0].getAttribute('aria-hidden'), 'true');
  // Öffnen: Fokus auf «Wie war es?»
  f.formular.fokussieren();
  assert.equal(f.dok.activeElement, f.finden('formular-titel')[0]);
});

test('Anstrengung: ein anderer Wert ersetzt, nochmals tippen lässt gewählt', () => {
  const f = bauen();
  f.werte()[6].click();
  f.werte()[2].click();
  f.werte()[2].click();
  assert.deepEqual(f.werte().map((w) => w.getAttribute('aria-pressed')), ['false', 'false', 'true', ...Array(7).fill('false')]);
});

test('Schalter Schmerzen: an und aus mit Wort und Satz, für Vorlesegeräte als Schalter', () => {
  const f = bauen();
  const schalter = f.schalter();
  const satz = f.finden('schalter-satz')[0];
  assert.equal(schalter.getAttribute('role'), 'switch');
  assert.equal(schalter.getAttribute('aria-checked'), 'false');
  assert.equal(f.finden('schalter-wort')[0].textContent, 'aus');
  assert.equal(satz.getAttribute('aria-live'), 'polite');
  assert.equal(satz.textContent, '');
  schalter.click();
  assert.equal(schalter.getAttribute('aria-checked'), 'true');
  assert.equal(f.finden('schalter-wort')[0].textContent, 'an');
  assert.equal(satz.textContent, SCHMERZEN_SATZ);
  schalter.click();
  assert.equal(satz.textContent, '');
});

test('Kriterium 10: die Notiz kommt als value aufs Feld, HTML bleibt Text', () => {
  const f = bauen({ daten: [{ schluessel: SCHLUESSEL, daten: gespeichert({ notiz: '<b>Erfunden</b>' }) }] });
  assert.equal(f.notiz().tagName, 'TEXTAREA');
  assert.equal(f.notiz().value, '<b>Erfunden</b>');
  assert.equal(f.karte.finden((e) => e.tagName === 'B').length, 0);
  assert.equal(f.karte.finden((e) => e.tagName === 'LABEL')[0].getAttribute('for'), f.notiz().id);
});

test('Ohne Anstrengung: Meldung bei der Skala, nichts gespeichert, Fokus auf 1', () => {
  const f = bauen();
  f.speichern();
  assert.deepEqual(f.gespeichertListe, []);
  const meldung = f.finden('meldung').find((m) => m.id === 'feedback-anstrengung-meldung');
  assert.equal(meldung.textContent, ANSTRENGUNG_FEHLER);
  assert.equal(meldung.getAttribute('aria-live'), 'polite', 'wird angesagt');
  assert.equal(f.finden('skala')[0].getAttribute('aria-describedby'), meldung.id);
  assert.equal(f.dok.activeElement, f.werte()[0]);
  // Auch die Taste mit dem Fokus ist mit der Meldung verbunden
  assert.ok(f.werte().every((w) => w.getAttribute('aria-describedby') === meldung.id));
  // Gewählt: Meldung weg
  f.werte()[4].click();
  assert.equal(meldung.textContent, '');
  assert.ok(f.werte().every((w) => w.getAttribute('aria-describedby') === null));
  assert.equal(f.finden('skala')[0].getAttribute('aria-invalid'), null);
});

test('Notiz zu lang: Meldung schon beim Tippen, nichts gespeichert, Fokus auf die Notiz', () => {
  const f = bauen();
  f.werte()[6].click();
  tippen(f.notiz(), 'x'.repeat(2040));
  const meldung = f.finden('meldung').find((m) => m.id === 'feedback-notiz-meldung');
  assert.equal(meldung.textContent, '40 Zeichen zu viel. Kürze die Notiz.');
  assert.equal(f.notiz().getAttribute('aria-invalid'), 'true');
  assert.equal(f.notiz().getAttribute('aria-describedby'), meldung.id);
  assert.equal(meldung.getAttribute('aria-live'), 'polite', 'wird schon beim Tippen angesagt');
  f.speichern();
  assert.deepEqual(f.gespeichertListe, []);
  assert.equal(f.dok.activeElement, f.notiz());
  // Nichts wird abgeschnitten: gekürzt geht es
  assert.equal(f.notiz().value.length, 2040);
  tippen(f.notiz(), 'x'.repeat(2000));
  assert.equal(meldung.textContent, '');
  f.speichern();
  assert.equal(f.gespeichertListe.length, 1);
});

test('Gültig: genau ein speichern mit Schlüssel und Dokument; Gewicht aus dem Plan zählt nie', () => {
  const f = bauen();
  f.werte()[6].click();
  tippen(f.notiz(), 'Erfundene Notiz');
  f.speichern();
  assert.deepEqual(f.gespeichertListe, [{
    schluessel: SCHLUESSEL,
    dokument: {
      schema: 1,
      datum: HEUTE,
      einheitId: 'erfunden-kraft',
      titel: 'Erfundene Kraft',
      art: 'kraft',
      ausweich: false,
      anstrengung: 7,
      schmerzen: false,
      notiz: 'Erfundene Notiz',
      uebungen: [],
      gespeichert: JETZT.toISOString(),
    },
  }]);
});

test('Schmerzen im Dokument: ein → true, bestehend true ausschalten → false, ohne Antippen → false', () => {
  const an = bauen();
  an.werte()[3].click();
  an.schalter().click();
  an.speichern();
  assert.equal(an.gespeichertListe[0].dokument.schmerzen, true);

  const aus = bauen({ daten: [{ schluessel: SCHLUESSEL, daten: gespeichert({ schmerzen: true }) }] });
  assert.equal(aus.schalter().getAttribute('aria-checked'), 'true', 'öffnet eingeschaltet');
  aus.schalter().click();
  aus.speichern();
  assert.equal(aus.gespeichertListe[0].dokument.schmerzen, false);

  const ohne = bauen();
  ohne.werte()[3].click();
  ohne.speichern();
  assert.equal(ohne.gespeichertListe[0].dokument.schmerzen, false);
});

test('Bestehende Rückmeldung: öffnet ausgefüllt und behält ihre Übungen genau wie gespeichert', () => {
  const uebungen = [
    { uebung: 'druecken', name: 'Erfundenes Drücken', kg: 47.5, von: 6, bis: 8, ergebnis: 'mitte' },
    { uebung: 'weg', name: 'Erfundene Übung, nicht mehr im Plan', kg: 20, anzahl: 2, ergebnis: 'geschafft' },
  ];
  const faelle = {
    'gleicher Plan': einheitErstellen(),
    'Spanne geändert': einheitErstellen({ wiederholungen: { von: 8, bis: 10 } }),
    'andere Anzahl': einheitErstellen({ anzahl: 2 }),
  };
  for (const [fall, einheit] of Object.entries(faelle)) {
    const f = bauen({ einheit, daten: [{ schluessel: SCHLUESSEL, daten: gespeichert({ uebungen }) }] });
    assert.equal(f.werte()[5].getAttribute('aria-pressed'), 'true', fall);
    assert.equal(f.notiz().value, 'Erfundene Notiz', fall);
    f.speichern();
    assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, uebungen, fall);
  }
});

test('Ausweichtraining: gewählt oder aus der bestehenden Rückmeldung, mit dessen Titel', () => {
  const gewaehlt = bauen({ gewaehlt: true });
  assert.equal(gewaehlt.finden('formular-einheit')[0].textContent, 'Erfundener Ersatz');
  gewaehlt.werte()[7].click();
  gewaehlt.speichern();
  assert.equal(gewaehlt.gespeichertListe[0].dokument.ausweich, true);
  assert.equal(gewaehlt.gespeichertListe[0].dokument.titel, 'Erfundener Ersatz');
  assert.equal(gewaehlt.gespeichertListe[0].dokument.art, 'kraft');

  const bestehend = bauen({ daten: [{ schluessel: SCHLUESSEL, daten: gespeichert({ ausweich: true, uebungen: [] }) }] });
  assert.equal(bestehend.finden('formular-einheit')[0].textContent, 'Erfundener Ersatz');
});

test('Abbrechen ruft abbrechen und speichert nichts', () => {
  const f = bauen();
  f.werte()[6].click();
  f.knopfMit('Abbrechen').click();
  assert.equal(f.abgebrochen(), 1);
  assert.deepEqual(f.gespeichertListe, []);
});

// Spec 006, Teil 6-4b2: Gewichtszeilen. Alle Übungen und Gewichte sind erfunden.
/** Erfundene Einheit heute mit mehreren Übungen. */
function kraftEinheit(schritte) {
  return planPruefen({ schema: 1, einheiten: [{ id: 'erfunden-kraft', datum: HEUTE, art: 'kraft', titel: 'Erfundene Kraft', schritte }] }, HEUTE).einheiten[0];
}
const drueckenSchritt = (kg = null, extra = {}) => ({
  text: 'Erfundenes Drücken', uebung: 'druecken', runden: 3, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg }, steigerung: 2.5, ...extra,
});
const tragenSchritt = (kg = null) => ({ text: 'Erfundenes Tragen', uebung: 'tragen', distanzM: 40, gewicht: { kg, anzahl: 2 } });
/** Suchhilfen in der n-ten Gewichtszeile. */
const zeileVon = (f, n) => {
  const block = f.finden('uebung')[n];
  const in_ = (klasse) => block.finden((e) => e.classList.contains(klasse));
  return {
    block,
    feld: in_('kg-feld')[0],
    weniger: in_('kg-knopf')[0],
    mehr: in_('kg-knopf')[1],
    ergebnisse: in_('ergebnis'),
    ruhig: in_('uebung-ruhig')[0],
    gespeichert: in_('uebung-grund')[0],
    grund: in_('uebung-grund')[1],
    meldung: in_('meldung')[0],
  };
};
/** Frühere erfundene Rückmeldung (Vorwoche) für den Vorschlag. */
const vorwoche = (uebungen) => rueckmeldungenOrdnen([{
  schluessel: 'rueckmeldung/2026-12-24_erfunden-kraft',
  daten: {
    schema: 1, datum: '2026-12-24', einheitId: 'erfunden-kraft', anstrengung: 7, schmerzen: false, notiz: '', uebungen, gespeichert: '2026-12-24T18:00:00.000Z',
  },
}]);

test('Gewichte: ohne Übungen keine Überschrift und keine Erklärung', () => {
  const f = bauen({ einheit: kraftEinheit([{ text: 'Erfundenes Laufen', dauerMin: 30 }]) });
  assert.equal(f.finden('uebung').length, 0);
  assert.equal(f.finden('gewichte-erklaerung').length, 0);
  assert.ok(!f.finden('formular-frage').some((e) => e.textContent === 'Gewichte'));
});

test('Gewichte: Zeile mit Name, Feld als value, Beschriftung, «−»/«+» und Ergebnisgruppe', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50), tragenSchritt(24)]) });
  assert.ok(f.finden('formular-frage').some((e) => e.textContent === 'Gewichte'));
  assert.equal(f.finden('gewichte-erklaerung')[0].textContent, GEWICHTE_ERKLAERUNG);
  const d = zeileVon(f, 0);
  assert.equal(d.block.getAttribute('role'), 'group');
  assert.equal(d.block.getAttribute('aria-label'), 'Erfundenes Drücken');
  assert.equal(d.feld.tagName, 'INPUT');
  assert.equal(d.feld.value, '50');
  assert.equal(d.feld.getAttribute('inputmode'), 'decimal');
  assert.equal(d.feld.getAttribute('aria-label'), 'Gewicht Erfundenes Drücken in kg');
  assert.equal(d.weniger.getAttribute('aria-label'), 'Weniger Gewicht, Erfundenes Drücken');
  assert.equal(d.mehr.getAttribute('aria-label'), 'Mehr Gewicht, Erfundenes Drücken');
  assert.deepEqual(d.ergebnisse.map((e) => e.textContent), ['unter 6', '6 bis 7', 'alle Sätze 8']);
  assert.equal(d.ergebnisse[0].eltern.getAttribute('aria-label'), 'Wiederholungen im schwächsten Satz, Erfundenes Drücken');
  assert.equal(d.ruhig.textContent, '', 'Gewicht aus dem Plan: kein «Vorschlag»');
  const t = zeileVon(f, 1);
  assert.equal(t.feld.getAttribute('aria-label'), 'Gewicht Erfundenes Tragen in kg pro Hand');
  assert.equal(t.ruhig.textContent, 'pro Hand');
  assert.equal(t.feld.getAttribute('aria-describedby'), t.ruhig.id);
  assert.deepEqual(t.ergebnisse.map((e) => e.textContent), ['nicht geschafft', 'geschafft']);
});

test('Gewichte: «−» und «+» mit steigerung, sonst 1 kg; leer und «+» beginnt bei einer Stufe', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50), tragenSchritt(null)]) });
  const d = zeileVon(f, 0);
  d.mehr.click();
  assert.equal(d.feld.value, '52,5');
  d.weniger.click();
  d.weniger.click();
  assert.equal(d.feld.value, '47,5');
  const t = zeileVon(f, 1);
  assert.equal(t.feld.value, '', 'ohne Plan und Vorschlag leer, nie «0»');
  t.weniger.click();
  assert.equal(t.feld.value, '', '«−» bei leerem Feld ändert nichts');
  t.mehr.click();
  assert.equal(t.feld.value, '1');
  tippen(t.feld, '500');
  t.mehr.click();
  assert.equal(t.feld.value, '500', 'nie über 500');
});

test('Gewichte: Ergebnis wählen und nochmals tippen wählt ab', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50)]) });
  const d = zeileVon(f, 0);
  d.ergebnisse[2].click();
  assert.deepEqual(d.ergebnisse.map((e) => e.getAttribute('aria-pressed')), ['false', 'false', 'true']);
  d.ergebnisse[1].click();
  assert.deepEqual(d.ergebnisse.map((e) => e.getAttribute('aria-pressed')), ['false', 'true', 'false']);
  d.ergebnisse[1].click();
  assert.deepEqual(d.ergebnisse.map((e) => e.getAttribute('aria-pressed')), ['false', 'false', 'false']);
});

test('Kriterium 4: vorausgefüllte Gewichte aus Plan und Vorschlag allein werden nie gespeichert', () => {
  const liste = vorwoche([{ uebung: 'tragen', name: 'Erfundenes Tragen', kg: 24, anzahl: 2, ergebnis: 'geschafft' }]);
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50), tragenSchritt(null)]), liste });
  assert.equal(zeileVon(f, 1).feld.value, '24', 'Vorschlag steht im Feld');
  f.werte()[6].click();
  f.speichern();
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, []);
});

test('Gewichte: mit Ergebnis und gültigem Gewicht genau so im Dokument, getippt mit Komma', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50), tragenSchritt(null)]) });
  f.werte()[6].click();
  const d = zeileVon(f, 0);
  tippen(d.feld, '52,5');
  d.ergebnisse[2].click();
  const t = zeileVon(f, 1);
  tippen(t.feld, '26 kg');
  t.ergebnisse[1].click();
  f.speichern();
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, [
    { uebung: 'druecken', name: 'Erfundenes Drücken', kg: 52.5, von: 6, bis: 8, ergebnis: 'oben' },
    { uebung: 'tragen', name: 'Erfundenes Tragen', kg: 26, anzahl: 2, ergebnis: 'geschafft' },
  ]);
});

test('Gewichte: Ergebnis ohne gültiges Gewicht speichert nicht, mit Meldung beim Feld und Fokus dort', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50), tragenSchritt(null)]) });
  f.werte()[6].click();
  const t = zeileVon(f, 1);
  t.ergebnisse[1].click();
  assert.equal(t.meldung.textContent, '', 'vor dem Speichern keine Meldung');
  f.speichern();
  assert.deepEqual(f.gespeichertListe, []);
  assert.equal(t.meldung.textContent, 'Gib 0,5 bis 500 kg ein.');
  assert.equal(t.meldung.getAttribute('aria-live'), 'polite');
  assert.equal(t.feld.getAttribute('aria-invalid'), 'true');
  assert.equal(t.feld.getAttribute('aria-describedby'), `${t.meldung.id} ${t.ruhig.id}`, 'Meldung und «pro Hand»');
  assert.equal(f.dok.activeElement, t.feld);
  // Mehr als eine Stelle nach dem Komma: eigener Satz
  tippen(t.feld, '50,25');
  assert.equal(t.meldung.textContent, 'Gib höchstens eine Stelle nach dem Komma ein.');
  // Gültig: Meldung weg, dann speichern
  tippen(t.feld, '50,5');
  assert.equal(t.meldung.textContent, '');
  assert.equal(t.feld.getAttribute('aria-invalid'), null);
  f.speichern();
  assert.equal(f.gespeichertListe[0].dokument.uebungen[0].kg, 50.5);
});

test('Gewichte: abgewähltes Ergebnis nimmt die Meldung weg; Anstrengung fehlt zuerst, dann Fokus auf die 1', () => {
  const f = bauen({ einheit: kraftEinheit([tragenSchritt(null)]) });
  const t = zeileVon(f, 0);
  t.ergebnisse[1].click();
  f.speichern();
  assert.equal(f.dok.activeElement, f.werte()[0], 'Anstrengung fehlt: Fokus auf die 1');
  assert.equal(t.meldung.textContent, 'Gib 0,5 bis 500 kg ein.', 'alle Meldungen auf einmal');
  t.ergebnisse[1].click();
  assert.equal(t.meldung.textContent, '');
});

test('Vorschlag: «Vorschlag» und Grund für Vorlesegeräte am Feld, nach «+» weg, nach «−» wieder da', () => {
  const liste = vorwoche([
    { uebung: 'druecken', name: 'Erfundenes Drücken', kg: 50, von: 6, bis: 8, ergebnis: 'oben' },
    { uebung: 'tragen', name: 'Erfundenes Tragen', kg: 24, anzahl: 2, ergebnis: 'geschafft' },
  ]);
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(null), tragenSchritt(null)]), liste });
  const d = zeileVon(f, 0);
  assert.equal(d.feld.value, '52,5');
  assert.equal(d.ruhig.textContent, 'Vorschlag');
  assert.equal(d.grund.textContent, `Letztes Mal 50${NB}kg, alle Sätze 8. Darum 2,5${NB}kg mehr.`);
  assert.equal(d.feld.getAttribute('aria-describedby'), `${d.ruhig.id} ${d.grund.id}`);
  d.mehr.click();
  assert.equal(d.ruhig.textContent, '');
  assert.equal(d.grund.textContent, '');
  assert.equal(d.feld.getAttribute('aria-describedby'), null);
  d.weniger.click();
  assert.equal(d.ruhig.textContent, 'Vorschlag');
  // Mit Meldung: alle drei
  d.ergebnisse[0].click();
  tippen(d.feld, '52.5x');
  f.werte()[6].click();
  f.speichern();
  tippen(d.feld, '52.5');
  assert.equal(d.ruhig.textContent, 'Vorschlag', '«52.5» ist dasselbe wie «52,5»');
  const t = zeileVon(f, 1);
  assert.equal(t.ruhig.textContent, 'pro Hand · Vorschlag');
  assert.equal(t.grund.textContent, `Letztes Mal 24${NB}kg.`);
});

test('Kriterium 10: Namen und Gründe kommen als Text, HTML bleibt Text', () => {
  const f = bauen({ einheit: kraftEinheit([{ ...drueckenSchritt(50), text: '<b>Erfunden</b>' }]) });
  assert.equal(f.finden('uebung-name')[0].textContent, '<b>Erfunden</b>');
  assert.equal(f.karte.finden((e) => e.tagName === 'B').length, 0);
});

test('Ändern: Übung mit geänderter Spanne oder Anzahl bleibt, mit «Gespeichert: …»; neues Ergebnis ersetzt', () => {
  const alt = [
    { uebung: 'druecken', name: 'Erfundenes Drücken', kg: 50, von: 6, bis: 8, ergebnis: 'oben' },
    { uebung: 'tragen', name: 'Erfundenes Tragen', kg: 20, ergebnis: 'geschafft' },
  ];
  const einheit = kraftEinheit([drueckenSchritt(null, { wiederholungen: { von: 8, bis: 10 } }), tragenSchritt(24)]);
  const daten = [{ schluessel: SCHLUESSEL, daten: gespeichert({ uebungen: alt }) }];
  const f = bauen({ einheit, daten });
  const d = zeileVon(f, 0);
  const t = zeileVon(f, 1);
  assert.equal(d.gespeichert.textContent, `Gespeichert: 50${NB}kg mit 6 bis 8 Wiederholungen.`);
  assert.equal(t.gespeichert.textContent, `Gespeichert: 20${NB}kg.`);
  assert.equal(d.feld.getAttribute('aria-describedby'), d.gespeichert.id);
  tippen(f.notiz(), 'Nur die Notiz geändert');
  f.speichern();
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, alt, 'nichts geht still verloren');

  const neu = bauen({ einheit, daten });
  zeileVon(neu, 0).ergebnisse[1].click();
  assert.equal(zeileVon(neu, 0).gespeichert.textContent, '', 'mit Ergebnis kein «Gespeichert: …»');
  neu.speichern();
  assert.deepEqual(neu.gespeichertListe[0].dokument.uebungen, [
    { uebung: 'druecken', name: 'Erfundenes Drücken', kg: 50, von: 8, bis: 10, ergebnis: 'mitte' },
    alt[1],
  ]);
});

test('Ändern: bewusst abgewähltes Ergebnis entfernt die Übung', () => {
  const alt = [{ uebung: 'druecken', name: 'Erfundenes Drücken', kg: 47.5, von: 6, bis: 8, ergebnis: 'mitte' }];
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50)]), daten: [{ schluessel: SCHLUESSEL, daten: gespeichert({ uebungen: alt }) }] });
  const d = zeileVon(f, 0);
  assert.equal(d.feld.value, '47,5');
  assert.equal(d.ergebnisse[1].getAttribute('aria-pressed'), 'true');
  assert.equal(d.gespeichert.textContent, '', 'genau abgebildet: kein «Gespeichert: …»');
  d.ergebnisse[1].click();
  f.speichern();
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, []);
});

test('Wunsch von Can: die Meldung der Anstrengung steht unter «sehr leicht» und «alles gegeben»', () => {
  const f = bauen();
  const kinder = f.karte.children;
  const enden = kinder.findIndex((e) => e.classList.contains('skala-enden'));
  assert.equal(kinder[enden + 1].id, 'feedback-anstrengung-meldung');
  assert.ok(kinder.findIndex((e) => e.classList.contains('skala')) < enden);
});

test('Ändern: andere Anzahl und dazu ein Vorschlag, beide Sätze stehen, die alte Übung bleibt', () => {
  const alt = [{ uebung: 'tragen', name: 'Erfundenes Tragen', kg: 20, ergebnis: 'geschafft' }];
  const liste = vorwoche([{ uebung: 'tragen', name: 'Erfundenes Tragen', kg: 24, anzahl: 2, ergebnis: 'geschafft' }]);
  const f = bauen({ einheit: kraftEinheit([tragenSchritt(null)]), liste, daten: [{ schluessel: SCHLUESSEL, daten: gespeichert({ uebungen: alt }) }] });
  const t = zeileVon(f, 0);
  assert.equal(t.feld.value, '24');
  assert.equal(t.ruhig.textContent, 'pro Hand · Vorschlag');
  assert.equal(t.gespeichert.textContent, `Gespeichert: 20${NB}kg.`);
  assert.equal(t.grund.textContent, `Letztes Mal 24${NB}kg.`);
  assert.equal(t.feld.getAttribute('aria-describedby'), `${t.ruhig.id} ${t.gespeichert.id} ${t.grund.id}`);
  f.speichern();
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, alt);
});

// Gewichts-Regel von Can (nach 6-4c2): geändertes Gewicht ohne Ergebnis wird nicht gespeichert.
const ERGEBNIS_FEHLT_SATZ = 'Tippe noch an, wie es ging, oder leere das Feld.';

test('Gewichts-Regel: geändert ohne Ergebnis speichert nicht, Meldung bei der Übung, Fokus auf den ersten Ergebnisknopf', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50), tragenSchritt(null)]) });
  f.werte()[6].click();
  const d = zeileVon(f, 0);
  d.mehr.click();
  assert.equal(d.feld.value, '52,5');
  assert.equal(d.meldung.textContent, '', 'vor dem Speichern keine Meldung');
  f.speichern();
  assert.deepEqual(f.gespeichertListe, []);
  assert.equal(d.meldung.textContent, ERGEBNIS_FEHLT_SATZ);
  assert.equal(d.meldung.getAttribute('aria-live'), 'polite');
  assert.equal(f.dok.activeElement, d.ergebnisse[0]);
  assert.equal(d.feld.getAttribute('aria-invalid'), null, 'das Gewicht ist nicht falsch');
  assert.equal(d.feld.getAttribute('aria-describedby'), d.meldung.id);
  assert.ok(d.ergebnisse.every((e) => e.getAttribute('aria-describedby') === d.meldung.id), 'jeder Ergebnisknopf sagt die Meldung');
  assert.equal(zeileVon(f, 1).meldung.textContent, '', 'leere Zeile bleibt still');
  // Ergebnis gewählt: Meldung weg, Verweise weg, dann gespeichert
  d.ergebnisse[1].click();
  assert.equal(d.meldung.textContent, '');
  assert.ok(d.ergebnisse.every((e) => e.getAttribute('aria-describedby') === null));
  f.speichern();
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, [
    { uebung: 'druecken', name: 'Erfundenes Drücken', kg: 52.5, von: 6, bis: 8, ergebnis: 'mitte' },
  ]);
});

test('Gewichts-Regel: Meldung weg bei leerem Feld und beim vorausgefüllten Gewicht, auch als «50,0»', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50)]) });
  f.werte()[6].click();
  const d = zeileVon(f, 0);
  tippen(d.feld, '55');
  f.speichern();
  assert.equal(d.meldung.textContent, ERGEBNIS_FEHLT_SATZ);
  tippen(d.feld, '');
  assert.equal(d.meldung.textContent, '', 'Feld geleert');
  tippen(d.feld, '57,5');
  assert.equal(d.meldung.textContent, ERGEBNIS_FEHLT_SATZ, 'nach einem Speicherversuch passt sie sich jeder Änderung an');
  tippen(d.feld, '50,0');
  assert.equal(d.meldung.textContent, '', '«50,0» ist das vorausgefüllte «50»');
  f.speichern();
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, [], 'unverändert ohne Ergebnis: still nicht gespeichert');
});

test('Gewichts-Regel: leer oder unverändert ohne Ergebnis speichert still, ohne Meldung', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50), tragenSchritt(null)]) });
  f.werte()[6].click();
  f.speichern();
  assert.equal(f.gespeichertListe.length, 1);
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen, []);
  assert.ok([0, 1].every((n) => zeileVon(f, n).meldung.textContent === ''));
});

test('Gewichts-Regel: Fokus in der Reihenfolge des Formulars, Anstrengung zuerst, dann die erste Übung', () => {
  const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50), tragenSchritt(null)]) });
  const d = zeileVon(f, 0);
  const t = zeileVon(f, 1);
  tippen(t.feld, '24');
  f.speichern();
  assert.equal(f.dok.activeElement, f.werte()[0], 'Anstrengung fehlt: Fokus auf die 1');
  assert.equal(t.meldung.textContent, ERGEBNIS_FEHLT_SATZ, 'alle Meldungen auf einmal');
  f.werte()[6].click();
  // Erste Übung: Ergebnis ohne gültiges Gewicht, zweite: Ergebnis fehlt → Fokus aufs Feld der ersten
  d.ergebnisse[0].click();
  tippen(d.feld, 'abc');
  f.speichern();
  assert.equal(f.dok.activeElement, d.feld);
  assert.equal(d.feld.getAttribute('aria-invalid'), 'true');
  tippen(d.feld, '50');
  f.speichern();
  assert.equal(f.dok.activeElement, t.ergebnisse[0], 'dann der erste Ergebnisknopf der zweiten Übung');
  assert.deepEqual(f.gespeichertListe, []);
});

// Spec 006, Teil 6-5b1: Nachfrage «Eingaben verwerfen?». Alle Eingaben sind erfunden.
const SATZ_NORMAL = 'Deine Eingaben sind nicht gespeichert.';
const SATZ_SPEICHERT = 'Dein Feedback wird gerade gespeichert. Verwerfen schliesst nur das Formular.';
const SATZ_LETZTE = 'Deine letzten Änderungen sind nicht gespeichert.';
const nachfrageVon = (f) => f.finden('nachfrage')[0];
const satzVon = (f) => f.finden('nachfrage-satz')[0].textContent;

test('Nachfrage: nötig erst nach einer Änderung; zurück auf den Startwert ist keine Änderung', () => {
  const f = bauen();
  assert.equal(f.formular.nachfrageNoetig(), false, 'nur geöffnet');
  f.werte()[6].click();
  assert.equal(f.formular.nachfrageNoetig(), true, 'Anstrengung gewählt');
  f.werte()[5].click();
  assert.equal(f.formular.nachfrageNoetig(), true, 'andere Anstrengung');
  const g = bauen();
  tippen(g.notiz(), 'Erfundene Notiz');
  assert.equal(g.formular.nachfrageNoetig(), true);
  tippen(g.notiz(), '');
  assert.equal(g.formular.nachfrageNoetig(), false, 'Notiz wieder leer');
});

test('Nachfrage: «Feedback ändern» ohne Änderung fragt nicht, mit geändertem Gewicht schon', () => {
  const f = bauen({ daten: [{ schluessel: SCHLUESSEL, daten: gespeichert() }] });
  assert.equal(f.formular.nachfrageNoetig(), false);
  f.knopfMit('+').click();
  assert.equal(f.formular.nachfrageNoetig(), true);
});

test('Nachfrage: ersetzt «Feedback speichern» und «Abbrechen», Gruppe mit Namen und Satz, Fokus und Scrollen', () => {
  const f = bauen();
  f.werte()[6].click();
  const gruppe = nachfrageVon(f);
  assert.equal(gruppe.hidden, true, 'versteckt, bis gefragt wird');
  f.formular.fragen({ block: 'nearest' });
  assert.equal(gruppe.hidden, false);
  assert.equal(f.formular.frageOffen(), true);
  assert.equal(f.knopfMit('Feedback speichern').hidden, true);
  assert.equal(f.knopfMit('Abbrechen').hidden, true);
  assert.equal(gruppe.getAttribute('role'), 'group');
  assert.equal(gruppe.getAttribute('tabindex'), '-1');
  const frage = f.finden('nachfrage-frage')[0];
  assert.equal(frage.textContent, 'Eingaben verwerfen?');
  assert.equal(gruppe.getAttribute('aria-labelledby'), frage.id);
  assert.equal(gruppe.getAttribute('aria-describedby'), f.finden('nachfrage-satz')[0].id);
  assert.equal(f.finden('nachfrage-satz')[0].getAttribute('aria-live'), 'polite');
  assert.equal(satzVon(f), SATZ_NORMAL);
  assert.deepEqual(gruppe.children.map((k) => k.textContent), ['Eingaben verwerfen?', SATZ_NORMAL, 'Weiter ausfüllen', 'Verwerfen']);
  assert.equal(gruppe.children[2].className, 'hauptknopf');
  assert.equal(gruppe.children[3].className, 'formular-abbrechen');
  assert.equal(f.dok.activeElement, gruppe);
  assert.deepEqual(gruppe.fokusOptionen, { preventScroll: true });
  assert.deepEqual(gruppe.gescrollt, [{ block: 'nearest', behavior: 'auto' }], 'ohne Fenster ohne Animation');
});

test('Nachfrage: gleitend scrollen nur ohne reduzierte Bewegung', () => {
  for (const [reduziert, art] of [[false, 'smooth'], [true, 'auto']]) {
    const f = bauen({ fenster: { matchMedia: (abfrage) => ({ matches: abfrage === '(prefers-reduced-motion: reduce)' && reduziert }) } });
    f.werte()[6].click();
    f.formular.fragen();
    assert.deepEqual(nachfrageVon(f).gescrollt, [{ block: 'center', behavior: art }], String(reduziert));
  }
});

test('Nachfrage: «Weiter ausfüllen» → Frage weg, Knöpfe zurück, Fokus auf «Feedback speichern» ohne Scrollen', () => {
  const f = bauen();
  f.werte()[6].click();
  f.formular.fragen();
  f.knopfMit('Weiter ausfüllen').click();
  assert.equal(nachfrageVon(f).hidden, true);
  assert.equal(f.formular.frageOffen(), false);
  const sichern = f.knopfMit('Feedback speichern');
  assert.equal(sichern.hidden, false);
  assert.equal(f.knopfMit('Abbrechen').hidden, false);
  assert.equal(f.dok.activeElement, sichern);
  assert.deepEqual(sichern.fokusOptionen, { preventScroll: true });
  assert.equal(f.verworfen(), 0);
  assert.equal(f.werte()[6].getAttribute('aria-pressed'), 'true', 'Eingaben bleiben');
});

test('Nachfrage: «Verwerfen» ruft verwerfen, sonst nichts', () => {
  const f = bauen();
  f.werte()[6].click();
  f.formular.fragen();
  f.knopfMit('Verwerfen').click();
  assert.equal(f.verworfen(), 1);
  assert.equal(f.abgebrochen(), 0);
  assert.deepEqual(f.gespeichertListe, []);
});

test('Nachfrage: während des Speicherns immer nötig, Satz je nachdem, ob seit dem Senden geändert', () => {
  const f = bauen();
  f.werte()[6].click();
  f.speichern();
  f.formular.zustandSetzen('speichert');
  assert.equal(f.formular.nachfrageNoetig(), true);
  f.formular.fragen();
  assert.equal(satzVon(f), SATZ_SPEICHERT);
  assert.equal(f.finden('speicher-status')[0].hidden, true, 'Statuszeile versteckt, solange die Frage steht');
  f.knopfMit('Weiter ausfüllen').click();
  tippen(f.notiz(), 'Erfundene Notiz, danach');
  f.formular.fragen();
  assert.equal(satzVon(f), SATZ_LETZTE);
});

test('Nachfrage: Antwort während der Frage ändert nur den Satz; Warnung bzw. «frueher» erst nach «Weiter ausfüllen»', () => {
  const f = bauen();
  f.werte()[6].click();
  f.speichern();
  const gesendet = f.gespeichertListe[0].dokument;
  f.formular.zustandSetzen('speichert');
  f.formular.fragen();
  f.formular.zustandSetzen('fehler');
  const warnung = f.finden('speicher-warnung')[0];
  assert.equal(warnung.hidden, true, 'Warnung versteckt, solange die Frage steht');
  assert.equal(satzVon(f), SATZ_NORMAL);
  assert.equal(f.dok.activeElement, nachfrageVon(f), 'der Fokus springt nicht');
  f.knopfMit('Weiter ausfüllen').click();
  assert.equal(warnung.hidden, false);
  assert.equal(warnung.textContent, SPEICHERN_FEHLER);
  assert.ok(f.knopfMit('Nochmals speichern'));

  // Älterer Stand gespeichert, seither geändert: «letzte», danach «Der frühere Stand ist gespeichert.»
  tippen(f.notiz(), 'Erfundene Notiz, geändert');
  f.formular.fragen();
  f.formular.zustandSetzen('frueher', gesendet);
  assert.equal(satzVon(f), SATZ_LETZTE);
  assert.equal(f.finden('speicher-status')[0].hidden, true);
  f.knopfMit('Weiter ausfüllen').click();
  const status = f.finden('speicher-status')[0];
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, FRUEHER_GESPEICHERT);
});

test('Nachfrage: nach «frueher» nötig, solange die Eingaben vom gespeicherten Stand abweichen', () => {
  const f = bauen();
  f.werte()[6].click();
  f.speichern();
  const gesendet = f.gespeichertListe[0].dokument;
  tippen(f.notiz(), 'Erfundene Notiz');
  f.formular.zustandSetzen('frueher', gesendet);
  assert.equal(f.formular.nachfrageNoetig(), true);
  tippen(f.notiz(), '');
  assert.equal(f.formular.nachfrageNoetig(), false, 'wieder genau der gespeicherte Stand');
});

test('Nachfrage: Eingaben während der offenen Frage ändern den Satz sofort (Notiz, Skala, Schalter, Gewicht, Ergebnis)', () => {
  const wege = [
    ['Notiz', (f) => tippen(f.notiz(), 'Erfundene Notiz, während der Frage')],
    ['Skala', (f) => f.werte()[2].click()],
    ['Schalter', (f) => f.finden('schalter')[0].click()],
    ['Gewicht +', (f) => f.knopfMit('+').click()],
    ['Gewicht getippt', (f) => tippen(zeileVon(f, 0).feld, '52,5')],
    ['Ergebnis', (f) => zeileVon(f, 0).ergebnisse[1].click()],
  ];
  for (const [name, aendern] of wege) {
    const f = bauen({ einheit: kraftEinheit([drueckenSchritt(50)]) });
    f.werte()[6].click();
    f.speichern();
    f.formular.zustandSetzen('speichert');
    f.formular.fragen();
    assert.equal(satzVon(f), SATZ_SPEICHERT, name);
    aendern(f);
    assert.equal(satzVon(f), SATZ_LETZTE, `${name}: Die Änderung ist nicht unterwegs`);
    assert.equal(f.formular.frageOffen(), true, `${name}: Frage bleibt`);
  }
  // Zurück auf den gesendeten Stand: wieder «wird gerade gespeichert»
  const g = bauen();
  g.werte()[6].click();
  g.speichern();
  g.formular.zustandSetzen('speichert');
  g.formular.fragen();
  tippen(g.notiz(), 'Erfunden');
  assert.equal(satzVon(g), SATZ_LETZTE);
  tippen(g.notiz(), '');
  assert.equal(satzVon(g), SATZ_SPEICHERT);
});

test('Spec 006, Kriterium 1: Anstrengung und zwei Gewichte mit stimmenden Gewichten sind mit 5 Berührungen gespeichert', () => {
  const plan = {
    schema: 1,
    einheiten: [{
      id: 'erfunden-kraft', datum: HEUTE, art: 'kraft', titel: 'Erfundene Kraft',
      schritte: [
        { text: 'Erfundenes Drücken', uebung: 'druecken', runden: 3, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg: 50 }, steigerung: 2.5 },
        { text: 'Erfundenes Rudern', uebung: 'rudern', runden: 3, wiederholungen: { von: 8, bis: 10 }, gewicht: { kg: 40 }, steigerung: 2.5 },
      ],
    }],
  };
  const einheit = planPruefen(plan, HEUTE).einheiten[0];
  const f = bauen({ einheit });
  // Berührung 1 ist «Feedback geben» (öffnet dieses Formular), dann:
  let beruehrungen = 1;
  const tippen = (knopf) => { beruehrungen += 1; knopf.click(); };
  tippen(f.werte()[6]); // Anstrengung 7
  const ergebnisse = f.finden('ergebnis');
  tippen(ergebnisse[2]); // Drücken: alle Sätze 8
  tippen(ergebnisse[4]); // Rudern: 8 bis 9
  tippen(f.knopfMit('Feedback speichern'));
  assert.ok(beruehrungen <= 10);
  assert.equal(beruehrungen, 5);
  assert.equal(f.gespeichertListe.length, 1);
  assert.deepEqual(f.gespeichertListe[0].dokument.uebungen.map((u) => [u.uebung, u.kg, u.ergebnis]), [
    ['druecken', 50, 'oben'], ['rudern', 40, 'mitte'],
  ]);
});
