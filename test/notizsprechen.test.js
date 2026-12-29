// Tests «Notiz sprechen» im Formular (Spec 006, Abschnitt 5, Kriterium 12) mit der DOM-Nachbildung
// und nachgebauter Schnittstelle «dictation». Alle Daten und Texte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diktatErstellen } from '../src/diktat.js';
import { feedbackKnopfBestimmen } from '../src/formular.js';
import { formularErstellen } from '../src/formularansicht.js';
import {
  FERTIG_KNOPF, SPRECHEN_FEHLER, SPRECHEN_KNOPF, TASTATUR_SATZ, VOLL_SATZ, WEG_SATZ, ZUHOEREN_SATZ,
} from '../src/notizsprechen.js';
import { planPruefen } from '../src/plan.js';
import { diktatNachbauen } from './hilfen/diktat-nachbau.js';
import { dokumentErstellen } from './hilfen/mini-dom.js';

const HEUTE = '2026-12-31';
const JETZT = new Date('2026-12-31T17:00:00.000Z');
const warten = () => new Promise((ja) => setImmediate(ja));

function einheitErstellen() {
  const plan = { schema: 1, einheiten: [{ id: 'erfunden-lauf', datum: HEUTE, art: 'lauf', titel: 'Erfundener Lauf', schritte: [] }] };
  return planPruefen(plan, HEUTE).einheiten[0];
}

/**
 * Formular mit Verteiler. «nachbau»: nachgebaute Schnittstelle oder null (claude.use liefert null).
 * «bereit: false»: Die Antwort von claude.use fehlt noch.
 */
function bauen({
  nachbau = diktatNachbauen(), bereit = true, touch = false, zeitgeber, diktat: vorhanden,
} = {}) {
  const dok = dokumentErstellen([]);
  const diktat = vorhanden ?? diktatErstellen(zeitgeber ? { zeitgeber } : {});
  if (bereit && !vorhanden) diktat.setzen(nachbau?.api ?? null);
  const einheit = einheitErstellen();
  const knopf = feedbackKnopfBestimmen({ einheit, tagIso: HEUTE, heuteIso: HEUTE, stand: { zustand: 'da', daten: [] } });
  const gespeichert = [];
  const formular = formularErstellen(dok, {
    einheit, knopf, jetzt: () => JETZT, diktat, touch,
    speichern: (schluessel, dokument) => gespeichert.push({ schluessel, dokument }),
    abbrechen: () => {},
  });
  const karte = formular.element;
  const eins = (klasse) => karte.finden((e) => e.classList.contains(klasse))[0];
  return {
    dok, diktat, nachbau, formular, karte, gespeichert,
    sprechKnopf: () => eins('sprechen-knopf'),
    zeile: () => eins('sprechen'),
    satz: () => eins('sprechen-satz'),
    hinweis: () => eins('sprechen-hinweis'),
    vorlaeufig: () => eins('notiz-vorlaeufig'),
    sprechMeldung: () => karte.finden((e) => e.id === 'feedback-sprechen-meldung')[0],
    notiz: () => eins('notiz'),
    anstrengung: (wert) => karte.finden((e) => e.classList.contains('skala-wert'))[wert - 1].click(),
    speichern: () => karte.finden((e) => e.classList.contains('hauptknopf'))[0].click(),
    hauptknopf: () => karte.finden((e) => e.classList.contains('hauptknopf'))[0],
  };
}

const anzahlStarts = (nachbau) => nachbau.aufrufe.filter(([n]) => n === 'start').length;

test('Mit dictation: Knopf «Notiz sprechen» unter der Notiz, ohne dass ein Mikrofon startet', () => {
  const f = bauen();
  assert.equal(f.sprechKnopf().hidden, false);
  assert.equal(f.sprechKnopf().textContent, SPRECHEN_KNOPF);
  assert.equal(f.sprechKnopf().type, 'button');
  assert.equal(f.satz().getAttribute('role'), 'status');
  // Kriterium 12: Ohne Tippen auf «Notiz sprechen» startet nie ein Mikrofon
  assert.equal(anzahlStarts(f.nachbau), 0);
  f.anstrengung(7);
  f.notiz().value = 'Erfunden';
  f.notiz().ausloesen('input');
  f.speichern();
  assert.equal(anzahlStarts(f.nachbau), 0);
});

test('Antippen: start({ language: "de" }) sofort, derselbe Knopf heisst «Fertig», «Ich höre zu.»', () => {
  const f = bauen();
  const knopf = f.sprechKnopf();
  knopf.focus();
  knopf.click();
  assert.deepEqual(f.nachbau.aufrufe, [['start', { language: 'de' }]]);
  f.nachbau.zustand('listening');
  assert.equal(f.sprechKnopf(), knopf);
  assert.equal(knopf.textContent, FERTIG_KNOPF);
  assert.equal(f.satz().textContent, ZUHOEREN_SATZ);
  assert.equal(knopf.getAttribute('aria-describedby'), 'feedback-sprechen-satz');
  assert.equal(f.dok.activeElement, knopf);
  // «Fertig» hält an, die letzten Worte kommen noch
  knopf.click();
  assert.deepEqual(f.nachbau.aufrufe.at(-1), ['stop']);
  f.nachbau.zustand('finishing');
  f.nachbau.sagen(' Erfundenes Ende.');
  f.nachbau.zustand('idle', 'stopped');
  assert.equal(f.notiz().value, 'Erfundenes Ende.');
  assert.equal(knopf.textContent, SPRECHEN_KNOPF);
  assert.equal(f.satz().textContent, '');
});

test('Kriterium 12: Gesprochenes kommt ans Ende, Getipptes bleibt; Leerzeichen nur, wo nötig', () => {
  const f = bauen();
  f.notiz().value = 'Getippt erfunden.';
  f.notiz().ausloesen('input');
  f.sprechKnopf().click();
  f.nachbau.zustand('listening');
  f.nachbau.sagen(' Gesprochen erfunden.');
  f.nachbau.sagen(' Und noch mehr.');
  assert.equal(f.notiz().value, 'Getippt erfunden. Gesprochen erfunden. Und noch mehr.');
  // Endet die Notiz auf einem Zeilenumbruch, kommt kein Leerzeichen dazu
  f.notiz().value += '\n';
  f.notiz().ausloesen('input');
  f.nachbau.sagen(' Neue Zeile.');
  assert.equal(f.notiz().value, 'Getippt erfunden. Gesprochen erfunden. Und noch mehr.\nNeue Zeile.');
});

test('Vorläufiges steht ruhig unter dem Feld, nicht in der Notiz, und verschwindet mit dem Ende', () => {
  const f = bauen();
  f.sprechKnopf().click();
  f.nachbau.zustand('listening');
  f.nachbau.vorlaeufig('erfunden vorl');
  assert.equal(f.vorlaeufig().textContent, 'erfunden vorl …');
  assert.equal(f.vorlaeufig().getAttribute('aria-hidden'), 'true');
  assert.equal(f.notiz().value, '');
  f.nachbau.vorlaeufig('');
  assert.equal(f.vorlaeufig().textContent, '');
  f.nachbau.vorlaeufig('noch erfunden');
  f.nachbau.zustand('idle', 'stopped');
  assert.equal(f.vorlaeufig().textContent, '');
});

test('Gesprochener Text zählt als geänderte Eingabe (Nachfrage «Eingaben verwerfen?»)', () => {
  const f = bauen();
  assert.equal(f.formular.nachfrageNoetig(), false);
  f.sprechKnopf().click();
  f.nachbau.zustand('listening');
  assert.equal(f.formular.nachfrageNoetig(), false);
  f.nachbau.sagen(' Erfunden gesprochen.');
  assert.equal(f.formular.nachfrageNoetig(), true);
});

test('Gesprochenes während der offenen Frage bringt den Satz auf den Stand', () => {
  const f = bauen();
  f.anstrengung(7);
  f.formular.fragen();
  f.sprechKnopf().click();
  f.nachbau.zustand('listening');
  f.nachbau.sagen(' Erfunden.');
  assert.equal(f.notiz().value, 'Erfunden.');
  assert.equal(f.karte.finden((e) => e.classList.contains('nachfrage-satz'))[0].textContent, 'Deine Eingaben sind nicht gespeichert.');
});

test('beenden (Formular zu): stop(), späte Worte landen nirgends', () => {
  const f = bauen();
  f.sprechKnopf().click();
  f.nachbau.zustand('listening');
  f.nachbau.sagen(' Erfunden vorher.');
  f.formular.beenden();
  assert.deepEqual(f.nachbau.aufrufe.at(-1), ['stop']);
  f.nachbau.sagen(' Erfunden zu spät.');
  f.nachbau.zustand('idle', 'stopped');
  assert.equal(f.notiz().value, 'Erfunden vorher.');
});

test('Letzte Worte eines geschlossenen Formulars landen nie im nächsten Formular', () => {
  const nachbau = diktatNachbauen();
  const diktat = diktatErstellen();
  diktat.setzen(nachbau.api);
  const a = bauen({ diktat, nachbau });
  a.sprechKnopf().click();
  nachbau.zustand('listening');
  a.formular.beenden();
  nachbau.zustand('finishing');
  // Neues Formular, das gleich zu sprechen beginnt, während die alten Worte noch kommen
  const b = bauen({ diktat, nachbau });
  b.notiz().value = 'Erfunden B.';
  b.notiz().ausloesen('input');
  b.sprechKnopf().click();
  nachbau.sagen(' Alt erfunden.');
  nachbau.zustand('idle', 'stopped');
  nachbau.zustand('listening');
  nachbau.sagen(' Neu erfunden.');
  assert.equal(a.notiz().value, '');
  assert.equal(b.notiz().value, 'Erfunden B. Neu erfunden.');
  // Ohne Sprechen im neuen Formular: späte Worte fallen weg
  b.formular.beenden();
  const c = bauen({ diktat, nachbau });
  nachbau.sagen(' Ganz spät erfunden.');
  assert.equal(c.notiz().value, '');
});

test('Speichern beim Zuhören: zuerst die letzten Worte, dann genau ein Speichern mit ihnen', async () => {
  const nachbau = diktatNachbauen({ stopAntwort: 'haengt' });
  const f = bauen({ nachbau });
  f.anstrengung(6);
  f.notiz().value = 'Getippt erfunden.';
  f.notiz().ausloesen('input');
  f.sprechKnopf().click();
  nachbau.zustand('listening');
  f.speichern();
  assert.equal(f.hauptknopf().textContent, 'Wird gespeichert');
  // Doppelt tippen zählt einmal
  f.speichern();
  assert.equal(f.gespeichert.length, 0);
  nachbau.sagen(' Letzte erfundene Worte.');
  nachbau.stopBeenden();
  await warten();
  assert.equal(f.gespeichert.length, 1);
  assert.equal(f.gespeichert[0].dokument.notiz, 'Getippt erfunden. Letzte erfundene Worte.');
  assert.equal(f.hauptknopf().textContent, 'Feedback speichern');
});

test('Speichern beim Zuhören: hängt stop(), wird nach 5 Sekunden mit dem Text bisher gespeichert', async () => {
  const nachbau = diktatNachbauen({ stopAntwort: 'haengt' });
  const uhren = [];
  const zeitgeber = { setTimeout: (fn, ms) => { uhren.push({ fn, ms }); return uhren.length; }, clearTimeout: () => {} };
  const f = bauen({ nachbau, zeitgeber });
  f.anstrengung(6);
  f.sprechKnopf().click();
  nachbau.zustand('listening');
  nachbau.sagen(' Erfunden bisher.');
  f.speichern();
  assert.equal(uhren[0].ms, 5000);
  uhren[0].fn();
  await warten();
  assert.equal(f.gespeichert.length, 1);
  assert.equal(f.gespeichert[0].dokument.notiz, 'Erfunden bisher.');
});

test('Speichern beim Zuhören, dann Formular zu: nichts wird gespeichert', async () => {
  const nachbau = diktatNachbauen({ stopAntwort: 'haengt' });
  const f = bauen({ nachbau });
  f.anstrengung(6);
  f.sprechKnopf().click();
  nachbau.zustand('listening');
  f.speichern();
  f.formular.beenden();
  nachbau.stopBeenden();
  await warten();
  assert.equal(f.gespeichert.length, 0);
});

test('Speichern liest das Feld selbst: Text der Tastatur ohne «input» geht nicht verloren', () => {
  const f = bauen({ nachbau: null });
  f.anstrengung(5);
  f.notiz().value = 'Erfunden von der Tastatur eingesetzt';
  f.speichern();
  assert.equal(f.gespeichert[0].dokument.notiz, 'Erfunden von der Tastatur eingesetzt');
});

test('Bei 2000 Zeichen hört das Zuhören auf, «Die Notiz ist voll.», nichts wird abgeschnitten', () => {
  const f = bauen();
  f.notiz().value = 'e'.repeat(1990);
  f.notiz().ausloesen('input');
  f.sprechKnopf().click();
  f.nachbau.zustand('listening');
  f.nachbau.sagen(' erfunden ganz lang');
  assert.deepEqual(f.nachbau.aufrufe.at(-1), ['stop']);
  assert.equal(f.satz().textContent, VOLL_SATZ);
  // Die letzten Worte kommen noch dazu, ganz
  f.nachbau.sagen(' und mehr');
  f.nachbau.zustand('idle', 'stopped');
  assert.equal(f.notiz().value, `${'e'.repeat(1990)} erfunden ganz lang und mehr`);
  assert.match(f.karte.finden((e) => e.id === 'feedback-notiz-meldung')[0].textContent, /^\d+ Zeichen zu viel/);
  assert.equal(f.satz().textContent, VOLL_SATZ);
  // Bei voller Notiz startet «Notiz sprechen» nicht
  const vorher = anzahlStarts(f.nachbau);
  f.sprechKnopf().click();
  assert.equal(anzahlStarts(f.nachbau), vorher);
  assert.equal(f.satz().textContent, VOLL_SATZ);
});

test('Abgelehnt oder hier nicht möglich: Knopf weg bis zum Neuladen, Fokus in die Notiz, Satz statt Knopf', async () => {
  for (const [code, touch, satz] of [['not_granted', false, WEG_SATZ], ['unavailable', true, TASTATUR_SATZ]]) {
    const nachbau = diktatNachbauen({ startFehler: code });
    const f = bauen({ nachbau, touch });
    f.notiz().value = 'Erfunden bleibt';
    f.notiz().ausloesen('input');
    f.sprechKnopf().focus();
    f.sprechKnopf().click();
    await warten();
    assert.equal(f.sprechKnopf().hidden, true, code);
    assert.equal(f.dok.activeElement, f.notiz(), code);
    assert.equal(f.hinweis().textContent, satz, code);
    assert.equal(f.notiz().value, 'Erfunden bleibt');
    // Auch ein neues Formular hat keinen Knopf, und es wird nicht nochmals gefragt
    const neu = bauen({ diktat: f.diktat, nachbau });
    assert.equal(neu.sprechKnopf().hidden, true);
    assert.equal(anzahlStarts(nachbau), 1);
  }
});

test('Anderer Fehler: bernsteinfarbene Meldung, Knopf bleibt, Text bleibt; nächster Start nimmt sie weg', async () => {
  const nachbau = diktatNachbauen();
  const f = bauen({ nachbau });
  f.sprechKnopf().click();
  nachbau.zustand('listening');
  nachbau.sagen(' Erfunden gesagt.');
  nachbau.zustand('idle', 'upstream_error');
  assert.equal(f.sprechMeldung().textContent, SPRECHEN_FEHLER);
  assert.ok(f.sprechMeldung().classList.contains('meldung'));
  assert.equal(f.sprechMeldung().getAttribute('aria-live'), 'polite');
  assert.equal(f.sprechKnopf().hidden, false);
  assert.match(f.sprechKnopf().getAttribute('aria-describedby'), /feedback-sprechen-meldung/);
  assert.equal(f.notiz().value, 'Erfunden gesagt.');
  f.sprechKnopf().click();
  assert.equal(f.sprechMeldung().textContent, '');
});

test('Ohne dictation (null): kein Knopf; mit Touch der Satz zum Mikrofon der Tastatur, sonst nichts', () => {
  const mitTouch = bauen({ nachbau: null, touch: true });
  assert.equal(mitTouch.sprechKnopf().hidden, true);
  assert.equal(mitTouch.hinweis().textContent, TASTATUR_SATZ);
  assert.equal(mitTouch.notiz().tagName, 'TEXTAREA');
  const ohne = bauen({ nachbau: null, touch: false });
  assert.equal(ohne.hinweis().textContent, '');
  assert.equal(ohne.zeile().hidden, true);
  // Ganz ohne Verteiler (zum Beispiel in alten Tests) ebenso
  const dok = dokumentErstellen([]);
  const einheit = einheitErstellen();
  const knopf = feedbackKnopfBestimmen({ einheit, tagIso: HEUTE, heuteIso: HEUTE, stand: { zustand: 'da', daten: [] } });
  const formular = formularErstellen(dok, { einheit, knopf, jetzt: () => JETZT, speichern() {}, abbrechen() {} });
  assert.equal(formular.element.finden((e) => e.classList.contains('sprechen-knopf'))[0].hidden, true);
});

test('Antwort von claude.use kommt spät: Platz ist frei, der Knopf kommt dazu, der Fokus bleibt', () => {
  const nachbau = diktatNachbauen();
  const f = bauen({ nachbau, bereit: false });
  assert.ok(f.zeile().classList.contains('sprechen--platz'));
  assert.equal(f.zeile().hidden, false);
  assert.equal(f.sprechKnopf().hidden, true);
  f.notiz().focus();
  f.diktat.setzen(nachbau.api);
  assert.equal(f.sprechKnopf().hidden, false);
  assert.equal(f.dok.activeElement, f.notiz());
  // Kommt null, bleibt der Platz in diesem Formular frei
  const g = bauen({ bereit: false });
  g.diktat.setzen(null);
  assert.equal(g.zeile().hidden, false);
  assert.ok(g.zeile().classList.contains('sprechen--platz'));
  // Ein später geöffnetes Formular hält keinen Platz mehr frei
  const h = bauen({ diktat: g.diktat });
  assert.equal(h.zeile().hidden, true);
});

test('Kriterium 10: Gesprochenes kommt als value ins Feld, HTML bleibt Text', () => {
  const f = bauen();
  f.sprechKnopf().click();
  f.nachbau.zustand('listening');
  f.nachbau.vorlaeufig('<b>erfunden</b>');
  f.nachbau.sagen('<img src=x onerror=alert(1)>');
  assert.equal(f.notiz().value, '<img src=x onerror=alert(1)>');
  assert.equal(f.vorlaeufig().textContent, '<b>erfunden</b> …');
});

test('Speichern beim Zuhören ohne Anstrengung: Zeit läuft ab, Formular bleibt, Knopf heisst wieder «Notiz sprechen»', async () => {
  const nachbau = diktatNachbauen({ stopAntwort: 'haengt' });
  const uhren = [];
  const zeitgeber = { setTimeout: (fn, ms) => { uhren.push({ fn, ms }); return uhren.length; }, clearTimeout: () => {} };
  const f = bauen({ nachbau, zeitgeber });
  f.sprechKnopf().click();
  nachbau.zustand('listening');
  nachbau.sagen(' Erfunden gesprochen.');
  f.speichern();
  uhren[0].fn();
  await warten();
  assert.equal(f.gespeichert.length, 0, 'ohne Anstrengung wird nicht gespeichert');
  assert.equal(f.sprechKnopf().textContent, SPRECHEN_KNOPF);
  assert.equal(f.satz().textContent, '');
  assert.equal(f.notiz().value, 'Erfunden gesprochen.');
  // Ein neuer Start geht (die alte Sitzung ist bei der Plattform inzwischen zu Ende)
  nachbau.zustand('idle', 'stopped');
  f.sprechKnopf().click();
  assert.equal(nachbau.aufrufe.filter(([n]) => n === 'start').length, 2);
});

test('Spec 007, Fix: Getippter Text ohne Leerraum am Ende klebt nicht am Gesprochenen', () => {
  const f = bauen();
  f.notiz().value = 'Getippt.';
  f.notiz().ausloesen('input');
  f.sprechKnopf().click();
  f.nachbau.zustand('listening');
  f.nachbau.sagen('Es lief gut');
  assert.equal(f.notiz().value, 'Getippt. Es lief gut');
  // Weiteres Gesprochenes ohne Tippen dazwischen: so, wie die Schnittstelle es liefert
  f.nachbau.sagen(', erfunden');
  assert.equal(f.notiz().value, 'Getippt. Es lief gut, erfunden');
  // Nach erneutem Tippen gilt wieder ein Leerzeichen, aber nie vor einem Satzzeichen
  f.notiz().value += ' Mehr';
  f.notiz().ausloesen('input');
  f.nachbau.sagen('. Ende');
  assert.equal(f.notiz().value, 'Getippt. Es lief gut, erfunden Mehr. Ende');
  f.notiz().value += '!';
  f.notiz().ausloesen('input');
  f.nachbau.sagen('Noch erfunden');
  assert.equal(f.notiz().value, 'Getippt. Es lief gut, erfunden Mehr. Ende! Noch erfunden');
});
