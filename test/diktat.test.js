// Tests für den Verteiler «Notiz sprechen» (Spec 006, Abschnitt 5). Die Schnittstelle «dictation» ist
// nachgebaut. Alle Texte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LETZTE_WORTE_MS, diktatErstellen, diktatFolge, diktatPasst } from '../src/diktat.js';
import { diktatNachbauen } from './hilfen/diktat-nachbau.js';

/** Rufe eines Besitzers, die alles mitschreiben. */
function rufeMitschreiben() {
  const log = { zustand: [], final: [], vorlaeufig: [], fehler: 0 };
  return {
    log,
    rufe: {
      zustand: (s) => log.zustand.push(s),
      final: (t) => log.final.push(t),
      vorlaeufig: (t) => log.vorlaeufig.push(t),
      fehler: () => { log.fehler += 1; },
    },
  };
}

const warten = () => new Promise((ja) => setImmediate(ja));

test('diktatFolge: abgelehnt und nicht möglich → weg, beendet → still, sonst Fehler', () => {
  for (const code of ['not_granted', 'unavailable']) assert.equal(diktatFolge(code), 'weg');
  for (const code of ['stopped', 'viewer_stopped', 'hidden', 'time_limit', 'dismissed']) assert.equal(diktatFolge(code), 'still');
  for (const code of ['rate_limited', 'upstream_error', 'no_gesture', 'etwas-neues', undefined]) assert.equal(diktatFolge(code), 'fehler');
});

test('diktatPasst: nur ein Objekt mit allen Funktionen, sonst gilt es als nicht da', () => {
  assert.equal(diktatPasst(diktatNachbauen().api), true);
  assert.equal(diktatPasst(null), false);
  assert.equal(diktatPasst({ start() {} }), false);
  // Zum Beispiel ein Datenspeicher statt der Schnittstelle
  assert.equal(diktatPasst({ doc() {}, collection() {} }), false);
});

test('Stand: warten bis zur Antwort, dann da, fehlt bei null; Beobachter erfahren es', () => {
  const d = diktatErstellen();
  let gemeldet = 0;
  d.beiStand(() => { gemeldet += 1; });
  assert.equal(d.stand(), 'warten');
  d.setzen(null);
  assert.equal(d.stand(), 'fehlt');
  assert.equal(gemeldet, 1);
  // Eine zweite Antwort ändert nichts
  d.setzen(diktatNachbauen().api);
  assert.equal(d.stand(), 'fehlt');
  const e = diktatErstellen();
  e.setzen(diktatNachbauen().api);
  assert.equal(e.stand(), 'da');
});

test('Kriterium 12: ohne starten() wird nie start() aufgerufen', () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  d.beenden({});
  d.anhalten({});
  d.alleBeenden();
  assert.equal(nachbau.aufrufe.filter(([name]) => name === 'start').length, 0);
});

test('starten: start({ language: "de" }) sofort; Zustand und Worte gehen an den Besitzer', () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  const a = rufeMitschreiben();
  const besitzer = {};
  assert.equal(d.starten(besitzer, a.rufe), true);
  assert.deepEqual(nachbau.aufrufe, [['start', { language: 'de' }]]);
  nachbau.zustand('listening');
  nachbau.vorlaeufig('erfunden vorl');
  nachbau.sagen(' Erfundener Satz.');
  assert.deepEqual(a.log.zustand, ['listening']);
  assert.deepEqual(a.log.vorlaeufig, ['erfunden vorl']);
  assert.deepEqual(a.log.final, [' Erfundener Satz.']);
  assert.equal(d.aktiv(besitzer), true);
  nachbau.zustand('idle', 'stopped');
  assert.equal(d.aktiv(besitzer), false);
  assert.equal(a.log.fehler, 0);
});

test('starten geht nicht, solange die Antwort fehlt, ohne Schnittstelle und nach «weg»', () => {
  const d = diktatErstellen();
  assert.equal(d.starten({}, rufeMitschreiben().rufe), false);
  d.setzen(null);
  assert.equal(d.starten({}, rufeMitschreiben().rufe), false);
});

test('beenden: Worte, die danach kommen, landen nie bei einem anderen Formular', async () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  const alt = rufeMitschreiben();
  const neu = rufeMitschreiben();
  const formularA = {};
  const formularB = {};
  d.starten(formularA, alt.rufe);
  nachbau.zustand('listening');
  // Formular A geht zu: stop(), die Plattform liefert noch die letzten Worte
  d.beenden(formularA);
  assert.deepEqual(nachbau.aufrufe.at(-1), ['stop']);
  nachbau.zustand('finishing');
  // Formular B öffnet und startet, während A noch «finishing» ist
  d.starten(formularB, neu.rufe);
  nachbau.sagen(' Letzte Worte von A.');
  nachbau.zustand('idle', 'stopped');
  // Jetzt beginnt die Sitzung von B
  nachbau.zustand('listening');
  nachbau.sagen(' Worte von B.');
  await warten();
  assert.deepEqual(alt.log.final, []);
  assert.deepEqual(neu.log.final, [' Worte von B.']);
  assert.deepEqual(neu.log.zustand, ['listening']);
});

test('beenden ohne neues Formular: späte Worte fallen weg, auch Vorläufiges', () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  const a = rufeMitschreiben();
  const besitzer = {};
  d.starten(besitzer, a.rufe);
  nachbau.zustand('listening');
  d.beenden(besitzer);
  nachbau.vorlaeufig('erfunden');
  nachbau.sagen(' Erfunden spät.');
  nachbau.zustand('idle', 'stopped');
  assert.deepEqual(a.log, { zustand: ['listening'], final: [], vorlaeufig: [], fehler: 0 });
  assert.equal(d.aktiv(besitzer), false);
});

test('anhalten: stop(), die letzten Worte kommen noch beim Besitzer an', () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  const a = rufeMitschreiben();
  const besitzer = {};
  d.starten(besitzer, a.rufe);
  nachbau.zustand('listening');
  d.anhalten(besitzer);
  assert.deepEqual(nachbau.aufrufe.at(-1), ['stop']);
  nachbau.zustand('finishing');
  nachbau.sagen(' Erfundenes Ende.');
  nachbau.zustand('idle', 'stopped');
  assert.deepEqual(a.log.final, [' Erfundenes Ende.']);
  assert.deepEqual(a.log.zustand, ['listening', 'finishing', 'idle']);
});

test('fertigWarten: wartet auf stop(), danach kommen keine Worte mehr', async () => {
  const nachbau = diktatNachbauen({ stopAntwort: 'haengt' });
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  const a = rufeMitschreiben();
  const besitzer = {};
  d.starten(besitzer, a.rufe);
  nachbau.zustand('listening');
  let fertig = false;
  const warte = d.fertigWarten(besitzer).then(() => { fertig = true; });
  nachbau.sagen(' Letzte erfundene Worte.');
  await warten();
  assert.equal(fertig, false);
  nachbau.stopBeenden();
  await warte;
  assert.equal(fertig, true);
  nachbau.sagen(' Zu spät.');
  assert.deepEqual(a.log.final, [' Letzte erfundene Worte.']);
});

test('fertigWarten: höchstens 5 Sekunden, auch wenn stop() hängt', async () => {
  const nachbau = diktatNachbauen({ stopAntwort: 'haengt' });
  const uhren = [];
  const zeitgeber = { setTimeout: (fn, ms) => { uhren.push({ fn, ms }); return uhren.length; }, clearTimeout: () => {} };
  const d = diktatErstellen({ zeitgeber });
  d.setzen(nachbau.api);
  const besitzer = {};
  d.starten(besitzer, rufeMitschreiben().rufe);
  nachbau.zustand('listening');
  let fertig = false;
  const warte = d.fertigWarten(besitzer).then(() => { fertig = true; });
  assert.equal(uhren[0].ms, LETZTE_WORTE_MS);
  assert.equal(LETZTE_WORTE_MS, 5000);
  await warten();
  assert.equal(fertig, false);
  uhren[0].fn();
  await warte;
  assert.equal(fertig, true);
  assert.equal(d.aktiv(besitzer), false);
});

test('fertigWarten ohne Zuhören: sofort fertig, ohne stop()', async () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  await d.fertigWarten({});
  assert.deepEqual(nachbau.aufrufe, []);
});

test('Abgelehnt (not_granted) und nicht möglich (unavailable): Stand «weg», starten geht nicht mehr', async () => {
  for (const code of ['not_granted', 'unavailable']) {
    const nachbau = diktatNachbauen({ startFehler: code });
    const d = diktatErstellen();
    d.setzen(nachbau.api);
    const a = rufeMitschreiben();
    d.starten({}, a.rufe);
    await warten();
    assert.equal(d.stand(), 'weg', code);
    assert.equal(a.log.fehler, 0);
    assert.equal(d.starten({}, a.rufe), false);
    // Nicht nochmals gefragt
    assert.equal(nachbau.aufrufe.filter(([n]) => n === 'start').length, 1);
  }
});

test('«idle» mit Grund not_granted: ebenfalls weg', () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  d.starten({}, rufeMitschreiben().rufe);
  nachbau.zustand('listening');
  nachbau.zustand('idle', 'not_granted');
  assert.equal(d.stand(), 'weg');
});

test('Andere Fehler: fehler() beim Besitzer, der Knopf bleibt; still bei stopped und dismissed', async () => {
  for (const [code, erwartet] of [['upstream_error', 1], ['rate_limited', 1], ['stopped', 0], ['dismissed', 0]]) {
    const nachbau = diktatNachbauen({ startFehler: code });
    const d = diktatErstellen();
    d.setzen(nachbau.api);
    const a = rufeMitschreiben();
    const besitzer = {};
    d.starten(besitzer, a.rufe);
    await warten();
    assert.equal(a.log.fehler, erwartet, code);
    assert.equal(d.stand(), 'da');
    assert.equal(d.aktiv(besitzer), false);
  }
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  const a = rufeMitschreiben();
  d.starten({}, a.rufe);
  nachbau.zustand('listening');
  nachbau.zustand('idle', 'upstream_error');
  assert.equal(a.log.fehler, 1);
});

test('Wirft die Schnittstelle selbst, geht kein Fehler nach aussen', async () => {
  const kaputt = {
    start() { throw new Error('erfunden'); },
    stop() { throw new Error('erfunden'); },
    active() { throw new Error('erfunden'); },
    onState() {},
    onFinal() {},
    onPartial() {},
  };
  const d = diktatErstellen();
  d.setzen(kaputt);
  const a = rufeMitschreiben();
  const besitzer = {};
  assert.doesNotThrow(() => d.starten(besitzer, a.rufe));
  await warten();
  assert.equal(a.log.fehler, 1);
  assert.doesNotThrow(() => d.beenden(besitzer));
  await d.fertigWarten(besitzer);
});

test('alleBeenden: niemand bekommt danach Worte', () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  const a = rufeMitschreiben();
  d.starten({}, a.rufe);
  nachbau.zustand('listening');
  d.alleBeenden();
  nachbau.sagen(' Erfunden.');
  assert.deepEqual(a.log.final, []);
  assert.deepEqual(nachbau.aufrufe.at(-1), ['stop']);
});

test('Hört die Plattform nach beenden() während «starting» doch zu, kommt ein zweites stop()', () => {
  const nachbau = diktatNachbauen();
  const d = diktatErstellen();
  d.setzen(nachbau.api);
  const a = rufeMitschreiben();
  const besitzer = {};
  d.starten(besitzer, a.rufe);
  nachbau.zustand('starting');
  d.beenden(besitzer);
  assert.equal(nachbau.aufrufe.filter(([n]) => n === 'stop').length, 1);
  // Die Plattform hat das frühe stop() übergangen
  nachbau.zustand('listening');
  assert.equal(nachbau.aufrufe.filter(([n]) => n === 'stop').length, 2);
  nachbau.sagen(' Erfunden.');
  assert.deepEqual(a.log.final, []);
});
