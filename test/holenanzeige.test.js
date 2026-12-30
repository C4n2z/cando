// Tests der Anzeige beim Holen (Spec 008, Teil 8-4) mit der DOM-Nachbildung. Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  COACH_OHNE_TEXT, COACH_SCHREIBT, HOLEN_FEHLER, HOLEN_NOCHMALS, HOLT_SATZ,
} from '../src/holenanzeige.js';
import { kopfOhneLiveDaten } from '../src/kopf.js';
import { startseiteErstellen } from '../src/startseite.js';
import { testdatenErstellen } from '../src/testdaten.js';
import { dokumentErstellen, kennungenAus } from './hilfen/mini-dom.js';

const geruest = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const HEUTE = '2026-12-31';
const SCHLUESSEL = `auswertung/${HEUTE}_erfunden-locker`;
const lesbar = (text) => text.replaceAll(' ', ' ').replaceAll('⁠', '');

function aufbauen() {
  const dok = dokumentErstellen(kennungenAus(geruest));
  let nochmals = 0;
  const feedback = { jetzt: () => new Date('2026-12-31T17:00:00.000Z'), speichern: () => {} };
  const seite = startseiteErstellen(dok, HEUTE, kopfOhneLiveDaten(), { feedback, holenNochmals: () => { nochmals += 1; } });
  const daten = testdatenErstellen(HEUTE, 'auswertung');
  seite.planSetzen({ zustand: 'da', daten: daten.plan });
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  const ohneHeute = daten.auswertungen.filter((e) => !e.schluessel.endsWith(`${HEUTE}_erfunden-locker`));
  seite.auswertungenSetzen({ zustand: 'da', daten: ohneHeute });
  return {
    dok, seite, nochmals: () => nochmals, status: dok.getElementById('holen-status'),
  };
}

const training = (dok) => dok.getElementById('training');
const alle = (wurzel, klasse) => wurzel.finden((e) => e.classList.contains(klasse));
const knopf = (status) => status.finden((e) => e.tagName === 'BUTTON')[0];
// Erfundene, gerade geholte Auswertung, Text noch offen
const geholt = (mehr = {}) => ({
  schema: 1, datum: HEUTE, einheitId: 'erfunden-locker', titel: 'Lockerer Lauf', art: 'lauf', quelle: 'garmin',
  quelleId: '11111111111', coachStand: 'offen', dauerSek: 2760, distanzM: 7100, ...mehr,
});

test('Statuszeile: steht im Gerüst unter der Woche, höflich vorgelesen, ohne Fokus in der Tab-Reihenfolge', () => {
  assert.match(geruest, /id="tageszeile"[^]*<div class="holen-status" id="holen-status" role="status" tabindex="-1"><\/div>[^]*id="training"/);
});

test('Statuszeile: «Neue Trainings werden geholt.», danach leer; die Seite bleibt bedienbar', () => {
  const { dok, seite, status } = aufbauen();
  seite.holenMelden({ zustand: 'holt' });
  assert.equal(status.textContent, HOLT_SATZ);
  assert.equal(alle(status, 'holen-satz').length, 1);
  assert.equal(status.classList.contains('holen-status--fehler'), false, 'fester Platz von 32 px');
  // Bedienbar: ein anderer Tag lässt sich wählen, der Satz bleibt
  dok.getElementById('woche').children.find((t) => t.getAttribute('data-datum') === '2026-12-30').click();
  assert.equal(status.textContent, HOLT_SATZ);
  seite.holenMelden({ zustand: 'still' });
  assert.equal(status.textContent, '');
  assert.equal(status.children.length, 0);
});

test('Kriterium 7: die drei Fehlersätze, nur beim dritten «Nochmals versuchen», ruhig in Bernstein', () => {
  const { seite, status, nochmals } = aufbauen();
  for (const grund of ['verbindung', 'erlaubnis']) {
    seite.holenMelden({ zustand: 'fehler', grund });
    assert.equal(lesbar(status.textContent), `Hinweis: ${HOLEN_FEHLER[grund]}`, grund);
    assert.equal(knopf(status), undefined, `kein Knopf bei ${grund}`);
    assert.equal(status.classList.contains('holen-status--fehler'), true);
    assert.equal(alle(status, 'warnung').length, 1);
    assert.equal(alle(status, 'warn-satz').length, 1, '«!» mit Wort');
  }
  assert.equal(HOLEN_FEHLER.verbindung, 'Garmin ist nicht verbunden. Prüfe athletedata in den Einstellungen von Claude.');
  assert.equal(HOLEN_FEHLER.erlaubnis, 'CanDo darf deine Trainings nicht lesen. Erlaube athletedata, wenn Claude danach fragt.');
  assert.equal(HOLEN_FEHLER.allgemein, 'Neue Trainings lassen sich gerade nicht laden.');
  seite.holenMelden({ zustand: 'fehler', grund: 'allgemein' });
  assert.equal(lesbar(alle(status, 'warn-satz')[0].textContent), `Hinweis: ${HOLEN_FEHLER.allgemein}`);
  assert.equal(lesbar(knopf(status).textContent), `${HOLEN_NOCHMALS}, neue Trainings holen`);
  assert.equal(knopf(status).type, 'button');
  knopf(status).click();
  assert.equal(nochmals(), 1, 'holt sofort');
  // Ein unbekannter Grund gilt als allgemein, nie ein leerer Kasten
  seite.holenMelden({ zustand: 'fehler', grund: 'erfunden' });
  assert.ok(knopf(status));
});

test('Fokus: nach «Nochmals versuchen» auf die Zeile, bei neuem Fehler auf den neuen Knopf, sonst bleibt er', () => {
  const { dok, seite, status } = aufbauen();
  seite.holenMelden({ zustand: 'fehler', grund: 'allgemein' });
  assert.notEqual(dok.activeElement, knopf(status), 'der Fehler nimmt den Fokus nicht');
  knopf(status).focus();
  knopf(status).click();
  assert.equal(dok.activeElement, status, 'nie verloren');
  seite.holenMelden({ zustand: 'holt' });
  assert.equal(dok.activeElement, status);
  seite.holenMelden({ zustand: 'fehler', grund: 'allgemein' });
  assert.equal(dok.activeElement, knopf(status), 'auf den neuen Knopf');
  // Wieder: diesmal klappt es, der Fokus bleibt auf der leeren Zeile
  knopf(status).click();
  seite.holenMelden({ zustand: 'still' });
  assert.equal(dok.activeElement, status);
  // Hat Can den Fokus woanders hingesetzt, folgt er nicht mehr
  seite.holenMelden({ zustand: 'fehler', grund: 'allgemein' });
  knopf(status).click();
  const tagKnopf = dok.getElementById('woche').children[0];
  tagKnopf.focus();
  seite.holenMelden({ zustand: 'fehler', grund: 'allgemein' });
  assert.equal(dok.activeElement, tagKnopf);
});

test('«Dein Coach schreibt noch.» in der offenen Auswertung, dann der Text an derselben Stelle, Fokus bleibt', () => {
  const { dok, seite } = aufbauen();
  seite.auswertungDazu({ schluessel: SCHLUESSEL, daten: geholt() });
  seite.coachMelden({ schluessel: SCHLUESSEL, zustand: 'schreibt' });
  // Zugeklappt wird nichts neu gebaut, erst beim Aufklappen steht der Satz da
  assert.equal(alle(training(dok), 'coach-warten').length, 0);
  const ansehen = alle(training(dok), 'auswertung-knopf')[0];
  ansehen.click();
  const offen = alle(training(dok), 'auswertung')[0];
  assert.equal(offen.hidden, false);
  assert.equal(alle(offen, 'coach-warten')[0].textContent, COACH_SCHREIBT);
  assert.equal(alle(offen, 'coach-titel')[0].textContent, 'Dein Coach');
  const fokus = dok.activeElement;
  assert.equal(fokus.getAttribute('data-fokus').startsWith('auswertung:'), true);
  // Der Text kommt
  seite.auswertungDazu({ schluessel: SCHLUESSEL, daten: geholt({ coachStand: 'fertig', coach: ['Erfunden: Ruhig gelaufen.'] }) });
  seite.coachMelden({ schluessel: SCHLUESSEL, zustand: 'fertig' });
  const neu = alle(training(dok), 'auswertung')[0];
  assert.equal(neu.hidden, false, 'bleibt offen');
  assert.equal(alle(neu, 'coach-warten').length, 0);
  assert.deepEqual(alle(neu, 'coach-absatz').map((a) => a.textContent), ['Erfunden: Ruhig gelaufen.']);
  assert.equal(dok.activeElement.getAttribute('data-fokus'), fokus.getAttribute('data-fokus'), 'der Fokus bleibt');
  assert.equal((dok.activeElement.gescrollt ?? []).length, 0, 'nichts scrollt');
});

test('Kommt kein Text: «Dein Coach hat gerade keinen Text.» bis zum Zuklappen, beim nächsten Aufklappen weg', () => {
  const { dok, seite } = aufbauen();
  seite.auswertungDazu({ schluessel: SCHLUESSEL, daten: geholt() });
  alle(training(dok), 'auswertung-knopf')[0].click();
  seite.coachMelden({ schluessel: SCHLUESSEL, zustand: 'schreibt' });
  seite.coachMelden({ schluessel: SCHLUESSEL, zustand: 'ohne-text' });
  const offen = () => alle(training(dok), 'auswertung')[0];
  assert.equal(alle(offen(), 'coach-warten')[0].textContent, COACH_OHNE_TEXT, 'gleiche Stelle, ehrlicher Satz');
  alle(training(dok), 'auswertung-knopf')[0].click();
  alle(training(dok), 'auswertung-knopf')[0].click();
  assert.equal(offen().hidden, false);
  assert.equal(alle(offen(), 'coach').length, 0, 'beim nächsten Aufklappen weg');
  // War die Auswertung beim Ende zu, ist der Teil gleich weg
  seite.coachMelden({ schluessel: SCHLUESSEL, zustand: 'schreibt' });
  alle(training(dok), 'auswertung-knopf')[0].click();
  seite.coachMelden({ schluessel: SCHLUESSEL, zustand: 'ohne-text' });
  alle(training(dok), 'auswertung-knopf')[0].click();
  assert.equal(alle(offen(), 'coach').length, 0);
});

test('Offenes Training und offenes Formular warten: «schreibt» und «fertig» bauen erst danach neu', () => {
  for (const art of ['training', 'formular']) {
    const { dok, seite } = aufbauen();
    seite.auswertungDazu({ schluessel: SCHLUESSEL, daten: geholt() });
    alle(training(dok), 'auswertung-knopf')[0].click();
    const oeffnen = art === 'training'
      ? training(dok).finden((e) => e.getAttribute('data-fokus') === 'training')[0]
      : alle(alle(training(dok), 'auswertung')[0], 'feedback-knopf')[0];
    oeffnen.click();
    const offen = art === 'training' ? dok.getElementById('schritte') : alle(training(dok), 'formular')[0];
    assert.ok(offen, art);
    if (art === 'training') assert.equal(offen.hidden, false);
    const vorher = alle(training(dok), 'auswertung')[0];
    seite.coachMelden({ schluessel: SCHLUESSEL, zustand: 'schreibt' });
    assert.equal(alle(training(dok), 'auswertung')[0], vorher, `${art}: nichts neu gebaut`);
    assert.equal(alle(training(dok), 'coach-warten').length, 0, art);
    if (art === 'formular') assert.equal(alle(training(dok), 'formular')[0], offen, 'das Formular bleibt');
  }
});

test('Fremde und kaputte Meldungen an coachMelden ändern nichts', () => {
  const { dok, seite } = aufbauen();
  seite.auswertungDazu({ schluessel: SCHLUESSEL, daten: geholt() });
  alle(training(dok), 'auswertung-knopf')[0].click();
  const vorher = alle(training(dok), 'auswertung')[0];
  // Fremde und kaputte Meldungen ändern nichts
  for (const falsch of [null, {}, { schluessel: 'plan/x', zustand: 'schreibt' }, { schluessel: SCHLUESSEL, zustand: 'erfunden' }]) {
    seite.coachMelden(falsch);
    assert.equal(alle(training(dok), 'auswertung')[0], vorher, JSON.stringify(falsch));
  }
  // «fertig» ohne vorheriges «schreibt» baut nichts
  seite.coachMelden({ schluessel: SCHLUESSEL, zustand: 'fertig' });
  assert.equal(alle(training(dok), 'auswertung')[0], vorher);
});
