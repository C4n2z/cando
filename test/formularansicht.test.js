// Tests der Anzeige «Feedback» (Spec 006, Teil 6-4b1) mit der DOM-Nachbildung. Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feedbackKnopfBestimmen } from '../src/formular.js';
import {
  ANSTRENGUNG_FEHLER, FORMULAR_TITEL, SCHMERZEN_SATZ, formularErstellen,
} from '../src/formularansicht.js';
import { planPruefen } from '../src/plan.js';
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
function bauen({ einheit = einheitErstellen(), daten = [], gewaehlt = false } = {}) {
  const dok = dokumentErstellen([]);
  const knopf = feedbackKnopfBestimmen({ einheit, tagIso: HEUTE, heuteIso: HEUTE, stand: { zustand: 'da', daten } });
  const gespeichertListe = [];
  let abgebrochen = 0;
  const formular = formularErstellen(dok, {
    einheit,
    knopf,
    gewaehlt,
    jetzt: () => JETZT,
    speichern: (schluessel, dokument) => gespeichertListe.push({ schluessel, dokument }),
    abbrechen: () => { abgebrochen += 1; },
  });
  const karte = formular.element;
  const finden = (klasse) => karte.finden((e) => e.classList.contains(klasse));
  const knopfMit = (text) => karte.finden((e) => e.tagName === 'BUTTON' && e.textContent === text)[0];
  return {
    dok, karte, formular, finden, knopfMit, gespeichertListe, abgebrochen: () => abgebrochen,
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

test('Wunsch von Can: die Meldung der Anstrengung steht unter «sehr leicht» und «alles gegeben»', () => {
  const f = bauen();
  const kinder = f.karte.children;
  const enden = kinder.findIndex((e) => e.classList.contains('skala-enden'));
  assert.equal(kinder[enden + 1].id, 'feedback-anstrengung-meldung');
  assert.ok(kinder.findIndex((e) => e.classList.contains('skala')) < enden);
});
