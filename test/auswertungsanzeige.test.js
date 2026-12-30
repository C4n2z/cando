// Tests der Anzeige der Auswertung (Spec 007, Teil 7-3) mit der DOM-Nachbildung. Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AUSWERTUNG_LADEFEHLER } from '../src/auswertung.js';
import { startseiteAufbauen, startseiteErstellen } from '../src/startseite.js';
import { kopfOhneLiveDaten } from '../src/kopf.js';
import { testdatenErstellen } from '../src/testdaten.js';
import { dokumentErstellen, kennungenAus } from './hilfen/mini-dom.js';

const geruest = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const HEUTE = '2026-12-31';
const MONTAG = '2026-12-28';
const DIENSTAG = '2026-12-29';
const MITTWOCH = '2026-12-30';
const lesbar = (text) => text.replaceAll(' ', ' ').replaceAll('⁠', '');

/** Startseite wie lokal mit Feedback; speichern legt ab und meldet «gespeichert». */
function aufbauen(daten = testdatenErstellen(HEUTE, 'auswertung')) {
  const dok = dokumentErstellen(kennungenAus(geruest));
  let seite = null;
  const feedback = {
    jetzt: () => new Date('2026-12-31T17:00:00.000Z'),
    speichern: (schluessel, dokument) => seite.gespeichertMelden({ schluessel, dokument }),
  };
  seite = startseiteAufbauen(dok, daten, HEUTE, { feedback });
  return { dok, seite };
}

const training = (dok) => dok.getElementById('training');
const alle = (dok, klasse) => training(dok).finden((e) => e.classList.contains(klasse));
const tag = (dok, iso) => dok.getElementById('woche').children.find((t) => t.getAttribute('data-datum') === iso).click();
const knopfMitText = (dok, text) => training(dok).finden((e) => e.tagName === 'BUTTON' && e.textContent === text)[0];
const auswertungKnopf = (dok) => alle(dok, 'auswertung-knopf')[0];
const auswertung = (dok) => alle(dok, 'auswertung')[0];
const sichtbareZahlen = (dok) => alle(dok, 'zahl-teile').map((z) => lesbar(z.kinder.map((k) => k.textContent).join(' ')));
const einheiten = (dok) => alle(dok, 'einheit');
/** true, wenn «e» in der aufklappbaren Auswertung steht. */
const inAuswertung = (dok, e) => alle(dok, 'auswertung').some((a) => a.finden((k) => k === e).length > 0);

test('Kriterium 1: mit Auswertung Zahlen und «Auswertung ansehen» statt der Dauer aus dem Plan', () => {
  const { dok } = aufbauen();
  tag(dok, MONTAG);
  assert.equal(alle(dok, 'training-titel')[0].textContent, 'Schwellenlauf');
  assert.equal(alle(dok, 'einheit-dauer').length, 0, 'keine Kurzfassung des Plans');
  assert.equal(alle(dok, 'etikett')[0].textContent, 'Erledigt');
  assert.equal(alle(dok, 'einheit-feedback')[0].textContent, 'Anstrengung 6 von 10', 'bleibt neben der Auswertung');
  assert.deepEqual(alle(dok, 'auswertung-ort')[0].finden((e) => e.classList.contains('ruhig-stueck')).map((e) => lesbar(e.textContent)),
    ['Erfundenes Dorf', 'geplant waren 1:15 h']);
  assert.deepEqual(sichtbareZahlen(dok), ['1:18 h', '12,4 km', '6:14 /km', '152 bpm Puls']);
  assert.deepEqual(alle(dok, 'auswertung-zahl').map((z) => lesbar(z.finden((e) => e.classList.contains('nur-vorlesen'))[0].textContent)),
    ['Dauer 1:18 h', 'Distanz 12,4 km', 'Pace 6:14 pro km', 'Puls im Schnitt 152 bpm']);
  const knopf = auswertungKnopf(dok);
  assert.equal(knopf.textContent, 'Auswertung ansehen');
  assert.equal(knopf.classList.contains('hauptknopf'), true);
  assert.equal(knopf.classList.contains('hauptknopf--zurueck'), false, 'zugeklappt die Hauptaktion');
  assert.equal(knopf.getAttribute('aria-expanded'), 'false');
  assert.equal(knopf.getAttribute('aria-controls'), auswertung(dok).id);
  assert.equal(auswertung(dok).hidden, true);
  // Feedback am bisherigen Ort, zurückhaltend
  const feedback = alle(dok, 'feedback-knopf')[0];
  assert.equal(feedback.textContent, 'Feedback ändern');
  assert.equal(feedback.classList.contains('feedback-knopf--haupt'), false);
  assert.equal(inAuswertung(dok, feedback), false);
  // «Training ansehen» bleibt erreichbar, aber zurückhaltend: die einzige Einheit hat eine Auswertung
  const trainingKnopf = training(dok).finden((e) => e.getAttribute('data-fokus') === 'training')[0];
  assert.equal(trainingKnopf.textContent, 'Training ansehen');
  assert.equal(trainingKnopf.classList.contains('hauptknopf--zurueck'), true);
});

test('Kriterium 1: ohne Auswertung bleibt alles wie in Spec 006, ohne Hinweis und ohne leere Karte', () => {
  const mit = aufbauen(testdatenErstellen(HEUTE, 'normal'));
  const ohne = aufbauen({ ...testdatenErstellen(HEUTE, 'normal'), auswertungen: undefined });
  for (const iso of [MONTAG, DIENSTAG, HEUTE]) {
    tag(mit.dok, iso);
    tag(ohne.dok, iso);
    assert.equal(training(mit.dok).textContent, training(ohne.dok).textContent, iso);
    assert.equal(alle(mit.dok, 'auswertung-knopf').length, 0);
    assert.equal(alle(mit.dok, 'auswertung-fehler').length, 0);
  }
  tag(mit.dok, MONTAG);
  assert.match(alle(mit.dok, 'einheit-dauer')[0].textContent, /75 min/);
});

test('Aufklappen: Zonen, Coach und Feedback als Hauptaktion nur am Ende; Knopf bleibt am Ort und hat den Fokus', () => {
  const { dok } = aufbauen();
  tag(dok, MONTAG);
  auswertungKnopf(dok).focus();
  auswertungKnopf(dok).click();
  const knopf = auswertungKnopf(dok);
  assert.equal(knopf.textContent, 'Auswertung schliessen');
  assert.equal(knopf.getAttribute('aria-expanded'), 'true');
  assert.equal(knopf.classList.contains('hauptknopf--zurueck'), true, 'aufgeklappt führt das Feedback');
  assert.equal(dok.activeElement, knopf, 'der Fokus bleibt auf dem Knopf');
  const inhalt = auswertung(dok);
  assert.equal(inhalt.hidden, false);
  // Reihenfolge der Spec (Abschnitt 2): nach den Zahlen Karte, Puls, Zonen, Pace, Coach, Feedback
  assert.deepEqual(inhalt.children.map((k) => k.className),
    ['karte', 'kurve kurve--puls', 'zonen', 'kurve kurve--pace', 'coach', 'feedback-knopf feedback-knopf--haupt']);
  // Das Feedback steht nur noch hier
  assert.equal(alle(dok, 'feedback-knopf').length, 1);
  // Zonen: Zone 5 oben, Spaltenköpfe «bpm» und «Zeit», Zone ohne Zeit mit «–»
  const zeilen = alle(dok, 'zonen-zeile');
  assert.deepEqual(zeilen.map((z) => lesbar(z.children[0].textContent)), ['Zone 5', 'Zone 4', 'Zone 3', 'Zone 2', 'Zone 1']);
  assert.deepEqual(zeilen.map((z) => lesbar(z.children[1].textContent)), ['ab 181', '166–180', '151–165', '136–150', '110–135']);
  assert.deepEqual(zeilen.map((z) => lesbar(z.children[3].textContent)), ['–keine Zeit', '10:00 min', '42:00 min', '18:00 min', '8:00 min']);
  assert.deepEqual(alle(dok, 'zonen-fuellung').map((f) => f.style.width), ['0%', '12.8%', '53.8%', '23.1%', '10.3%']);
  assert.deepEqual(alle(dok, 'zonen-fuellung').map((f) => f.classList.contains('zonen-fuellung--leer')), [true, false, false, false, false]);
  assert.deepEqual(training(dok).finden((e) => e.tagName === 'TH' && e.getAttribute('scope') === 'col').map((e) => e.textContent),
    ['Zone', 'bpm', '', 'Zeit']);
  assert.equal(alle(dok, 'zonen-balken-zelle').every((z) => z.getAttribute('aria-hidden') === 'true'), true);
  // Coach mit Herkunft
  assert.deepEqual(alle(dok, 'coach-absatz').length, 2);
  assert.equal(alle(dok, 'coach-herkunft')[0].textContent, 'Aus deinen Garmin-Daten vom 28. Dezember');
  // Schliessen: zu, Fokus wieder auf demselben Knopf, Feedback wieder am alten Ort
  auswertungKnopf(dok).click();
  assert.equal(auswertungKnopf(dok).textContent, 'Auswertung ansehen');
  assert.equal(dok.activeElement, auswertungKnopf(dok));
  assert.equal(alle(dok, 'feedback-knopf')[0].classList.contains('feedback-knopf--haupt'), false);
});

test('Kraft ohne Distanz: nur Dauer und Puls, Coach ohne Herkunft, «Feedback geben»', () => {
  const { dok } = aufbauen();
  tag(dok, DIENSTAG);
  assert.deepEqual(sichtbareZahlen(dok), ['41 min', '118 bpm Puls']);
  assert.equal(alle(dok, 'auswertung-zahlen')[0].classList.contains('auswertung-zahlen--2'), true);
  assert.equal(alle(dok, 'etikett')[0].textContent, 'Erledigt', 'die Auswertung gilt vor «erledigt: false» aus dem Plan');
  assert.deepEqual(alle(dok, 'auswertung-ort')[0].finden((e) => e.classList.contains('ruhig-stueck')).map((e) => lesbar(e.textContent)),
    ['geplant waren 40 min']);
  auswertungKnopf(dok).click();
  // Kraft: Puls-Kurve, aber nie Pace (nur bei «lauf»)
  assert.deepEqual(auswertung(dok).children.map((k) => k.className), ['kurve kurve--puls', 'coach', 'feedback-knopf feedback-knopf--haupt']);
  assert.equal(alle(dok, 'coach-herkunft').length, 0, 'andere Quelle: keine Herkunft');
  assert.equal(alle(dok, 'feedback-knopf')[0].textContent, 'Feedback geben');
});

test('Kriterium 8: Text vom Coach und alle Werte kommen als Text auf die Seite', () => {
  const daten = testdatenErstellen(HEUTE, 'auswertung');
  daten.auswertungen[0].daten = {
    ...daten.auswertungen[0].daten,
    titel: '<img src=x onerror=1>', ort: '<b>Erfunden</b>', coach: ['<script>erfunden</script>'],
  };
  const { dok } = aufbauen(daten);
  tag(dok, MONTAG);
  auswertungKnopf(dok).click();
  assert.equal(alle(dok, 'training-titel')[0].textContent, '<img src=x onerror=1>');
  assert.equal(alle(dok, 'coach-absatz')[0].textContent, '<script>erfunden</script>');
  assert.equal(alle(dok, 'coach-absatz')[0].children.length, 0, 'kein Element daraus');
  assert.equal(training(dok).finden((e) => ['IMG', 'SCRIPT', 'B'].includes(e.tagName)).length, 0);
});

test('Formular: ersetzt den Feedback-Knopf, zu unter dem Knopf, offen am Ende der Auswertung; nur eine Hauptaktion', () => {
  const { dok } = aufbauen();
  tag(dok, DIENSTAG);
  alle(dok, 'feedback-knopf')[0].click();
  assert.equal(alle(dok, 'formular').length, 1);
  assert.equal(alle(dok, 'feedback-knopf').length, 0, 'das Formular ersetzt den Knopf');
  assert.equal(inAuswertung(dok, alle(dok, 'formular')[0]), false, 'zugeklappt am bisherigen Ort');
  assert.equal(auswertungKnopf(dok).classList.contains('hauptknopf--zurueck'), true, '«Feedback speichern» führt');
  auswertungKnopf(dok).click();
  assert.equal(inAuswertung(dok, alle(dok, 'formular')[0]), true, 'aufgeklappt am Ende der Auswertung');
  assert.equal(alle(dok, 'auswertung')[0].children.at(-1), alle(dok, 'formular')[0]);
});

test('«Auswertung schliessen» bei offenem Formular: bei Eingaben zuerst «Eingaben verwerfen?», dann zu', () => {
  const { dok } = aufbauen();
  tag(dok, DIENSTAG);
  auswertungKnopf(dok).click();
  alle(dok, 'feedback-knopf')[0].click();
  alle(dok, 'skala-wert')[6].click();
  auswertungKnopf(dok).click();
  assert.equal(alle(dok, 'nachfrage')[0]?.hidden, false, 'die Frage steht');
  assert.equal(auswertung(dok).hidden, false, 'bis dahin bleibt die Auswertung offen');
  knopfMitText(dok, 'Verwerfen').click();
  assert.equal(alle(dok, 'formular').length, 0);
  assert.equal(auswertungKnopf(dok).textContent, 'Auswertung ansehen');
  assert.equal(dok.activeElement, auswertungKnopf(dok));
  // Ohne Eingaben: gleich zu
  auswertungKnopf(dok).click();
  alle(dok, 'feedback-knopf')[0].click();
  auswertungKnopf(dok).click();
  assert.equal(alle(dok, 'formular').length, 0);
  assert.equal(auswertungKnopf(dok).getAttribute('aria-expanded'), 'false');
});

test('Zwei Einheiten, eine ohne Auswertung: «Training ansehen» bleibt die Hauptaktion des Trainings', () => {
  const { dok } = aufbauen();
  tag(dok, MITTWOCH);
  assert.equal(einheiten(dok).length, 2);
  assert.equal(alle(dok, 'auswertung-knopf').length, 1, 'nur der Kurs hat eine Auswertung');
  const trainingKnopf = training(dok).finden((e) => e.getAttribute('data-fokus') === 'training')[0];
  assert.equal(trainingKnopf.classList.contains('hauptknopf--zurueck'), false);
  // Kurs mit Ausweichtraining im Plan und ohne Feedback: «geplant waren» fällt weg
  assert.deepEqual(alle(dok, 'auswertung-ort')[0].finden((e) => e.classList.contains('ruhig-stueck')).map((e) => e.textContent),
    ['Erfundene Halle']);
  // Die Mobilität bleibt wie in Spec 006
  assert.match(lesbar(einheiten(dok)[1].textContent), /^Mobilitätca. 20 min/);
  // Vorlesegeräte hören bei mehreren Einheiten den Titel am Knopf
  assert.equal(lesbar(auswertungKnopf(dok).textContent), 'Auswertung ansehen, HYROX-Kurs');
});

test('Keine Auswertung an kommenden Tagen, bei «Ruhe», doppelter id oder unpassendem Schlüssel', () => {
  const daten = testdatenErstellen(HEUTE, 'auswertung');
  const morgen = '2027-01-01';
  const auswertungFuer = (datum, einheitId) => ({
    schluessel: `auswertung/${datum}_${einheitId}`,
    daten: { schema: 1, datum, einheitId, dauerSek: 1800, titel: 'Erfunden' },
  });
  daten.auswertungen.push(auswertungFuer(morgen, 'erfunden-intervalle'));
  // Doppelte id am Dienstag
  daten.plan.einheiten.push({ ...daten.plan.einheiten.find((e) => e.id === 'erfunden-ziehen'), titel: 'Erfundene Kopie' });
  const { dok } = aufbauen(daten);
  tag(dok, morgen);
  assert.equal(alle(dok, 'auswertung-knopf').length, 0, 'kommender Tag');
  tag(dok, DIENSTAG);
  assert.equal(alle(dok, 'auswertung-knopf').length, 0, 'doppelte id');
  // Schlüssel passt nicht zum Inhalt
  const falsch = testdatenErstellen(HEUTE, 'auswertung');
  falsch.auswertungen[0].daten = { ...falsch.auswertungen[0].daten, einheitId: 'erfunden-anders' };
  const zweite = aufbauen(falsch);
  tag(zweite.dok, MONTAG);
  assert.equal(alle(zweite.dok, 'auswertung-knopf').length, 0);
});

/** Startseite wie im Artefakt: Plan und Stände kommen über die Setzer. */
function artefakt() {
  const dok = dokumentErstellen(kennungenAus(geruest));
  const feedback = { jetzt: () => new Date('2026-12-31T17:00:00.000Z'), speichern: () => {} };
  const seite = startseiteErstellen(dok, HEUTE, kopfOhneLiveDaten(), { feedback });
  const daten = testdatenErstellen(HEUTE, 'auswertung');
  seite.planSetzen({ zustand: 'da', daten: daten.plan });
  return { dok, seite, daten };
}

test('Ladefehler: «Die Auswertung lässt sich gerade nicht laden.» einmal unter der letzten Einheit, heute und vorher', () => {
  const { dok, seite } = artefakt();
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  seite.auswertungenSetzen({ zustand: 'fehler' });
  const satz = () => alle(dok, 'auswertung-fehler').map((e) => lesbar(e.textContent));
  assert.deepEqual(satz(), [`Hinweis: ${AUSWERTUNG_LADEFEHLER}`], 'heute');
  assert.equal(alle(dok, 'auswertung-fehler')[0].classList.contains('warnung'), true, 'Bernstein mit «!»');
  tag(dok, MITTWOCH);
  assert.equal(satz().length, 1, 'einmal pro Tag, auch bei zwei Einheiten');
  const kinder = training(dok).children;
  assert.equal(kinder.indexOf(alle(dok, 'auswertung-fehler')[0]), kinder.indexOf(einheiten(dok).at(-1)) + 1, 'unter der letzten Einheit');
  tag(dok, '2027-01-01');
  assert.deepEqual(satz(), [], 'kommender Tag');
  tag(dok, '2027-01-02');
  assert.deepEqual(satz(), [], 'Ruhetag');
  // Das Training bleibt nutzbar
  tag(dok, HEUTE);
  assert.equal(training(dok).finden((e) => e.getAttribute('data-fokus') === 'training')[0].textContent, 'Training ansehen');
});

test('Laden: die Kurzfassung bleibt ohne Hinweis; die Auswertung kommt, ohne dass der Fokus verloren geht', () => {
  const { dok, seite, daten } = artefakt();
  tag(dok, MONTAG);
  const vorher = training(dok).textContent;
  assert.match(lesbar(vorher), /75 min/);
  assert.equal(alle(dok, 'auswertung-fehler').length, 0);
  const tagKnopf = dok.getElementById('woche').children.find((t) => t.getAttribute('data-datum') === MONTAG);
  tagKnopf.focus();
  seite.auswertungenSetzen({ zustand: 'da', daten: daten.auswertungen });
  assert.equal(alle(dok, 'auswertung-knopf').length, 1);
  assert.equal(dok.activeElement.getAttribute('data-fokus'), `tag:${MONTAG}`, 'Fokus bleibt auf dem Tag');
});

test('Rückmeldungen laden noch: «Erledigt» aus der Auswertung, ohne «geplant waren» beim Kurs mit Ausweichtraining', () => {
  const { dok, seite, daten } = artefakt();
  seite.auswertungenSetzen({ zustand: 'da', daten: daten.auswertungen });
  tag(dok, MONTAG);
  assert.equal(alle(dok, 'etikett')[0].textContent, 'Erledigt');
  assert.equal(alle(dok, 'feedback-knopf')[0].getAttribute('aria-disabled'), 'true', 'Feedback gesperrt, solange es lädt');
  assert.deepEqual(alle(dok, 'auswertung-ort')[0].finden((e) => e.classList.contains('ruhig-stueck')).map((e) => lesbar(e.textContent)),
    ['Erfundenes Dorf', 'geplant waren 1:15 h'], 'ohne Ausweichtraining im Plan bleibt «geplant waren»');
  tag(dok, MITTWOCH);
  assert.deepEqual(alle(dok, 'auswertung-ort')[0].finden((e) => e.classList.contains('ruhig-stueck')).map((e) => e.textContent),
    ['Erfundene Halle']);
});

test('Training offen: die Auswertung wechselt erst nach «Training schliessen», mit Fokus auf dem Knopf', () => {
  const { dok, seite, daten } = artefakt();
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  tag(dok, MONTAG);
  const trainingKnopf = () => training(dok).finden((e) => e.getAttribute('data-fokus') === 'training')[0];
  trainingKnopf().click();
  seite.auswertungenSetzen({ zustand: 'da', daten: daten.auswertungen });
  assert.equal(alle(dok, 'auswertung-knopf').length, 0, 'solange das Training offen ist');
  assert.equal(alle(dok, 'schritte')[0].hidden, false);
  trainingKnopf().focus();
  trainingKnopf().click();
  assert.equal(alle(dok, 'auswertung-knopf').length, 1, 'nach dem Zuklappen');
  assert.equal(dok.activeElement, trainingKnopf());
});

test('Formular offen: eine neue Auswertung wartet, bis es zu ist (Spec 006)', () => {
  const { dok, seite, daten } = artefakt();
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  tag(dok, DIENSTAG);
  alle(dok, 'feedback-knopf')[0].click();
  const formular = alle(dok, 'formular')[0];
  seite.auswertungenSetzen({ zustand: 'da', daten: daten.auswertungen });
  assert.equal(alle(dok, 'formular')[0], formular, 'das Formular bleibt');
  assert.equal(alle(dok, 'auswertung-knopf').length, 0);
  knopfMitText(dok, 'Abbrechen').click();
  assert.equal(alle(dok, 'auswertung-knopf').length, 1);
});

test('Formular mit Eingaben: der wartende Stand gilt erst nach «Abbrechen» und «Verwerfen», der Fokus bleibt sichtbar', () => {
  const { dok, seite, daten } = artefakt();
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  tag(dok, DIENSTAG);
  alle(dok, 'feedback-knopf')[0].click();
  alle(dok, 'skala-wert')[6].click();
  seite.auswertungenSetzen({ zustand: 'da', daten: daten.auswertungen });
  knopfMitText(dok, 'Abbrechen').click();
  assert.equal(alle(dok, 'nachfrage')[0]?.hidden, false, 'zuerst die Frage');
  assert.equal(alle(dok, 'auswertung-knopf').length, 0, 'solange die Frage steht, wartet der Stand');
  knopfMitText(dok, 'Verwerfen').click();
  assert.equal(alle(dok, 'formular').length, 0);
  assert.equal(alle(dok, 'auswertung-knopf').length, 1, 'nach dem Verwerfen gilt der wartende Stand');
  // Der Fokus liegt auf einem sichtbaren Knopf, nicht in der zugeklappten Auswertung
  assert.equal(dok.activeElement?.tagName, 'BUTTON');
  assert.equal(inAuswertung(dok, dok.activeElement) && auswertung(dok).hidden, false);
});

test('Regel 6: der Hinweis nach Schmerzen bleibt über dem Training von heute, auch mit offener Auswertung', () => {
  const { dok } = aufbauen(testdatenErstellen(HEUTE, 'auswertung-schmerzen'));
  const hinweis = () => alle(dok, 'schmerz-hinweis');
  assert.equal(hinweis().length, 1);
  auswertungKnopf(dok).click();
  assert.equal(auswertung(dok).hidden, false);
  assert.equal(hinweis().length, 1);
  const kinder = training(dok).children;
  assert.ok(kinder.indexOf(hinweis()[0]) < kinder.indexOf(einheiten(dok)[0]), 'über der Einheit');
});

test('Mehrere Einheiten: eine Linie direkt vor «Training ansehen», auch unter dem Ladehinweis; bei einer Einheit keine', () => {
  const trainingKnopf = (dok) => training(dok).finden((e) => e.getAttribute('data-fokus') === 'training')[0];
  const vorKnopf = (dok) => {
    const kinder = training(dok).children;
    return kinder[kinder.indexOf(trainingKnopf(dok)) - 1];
  };
  const { dok } = aufbauen();
  tag(dok, MITTWOCH);
  assert.equal(alle(dok, 'training-trenner').length, 1);
  assert.equal(vorKnopf(dok), alle(dok, 'training-trenner')[0], 'direkt vor dem Knopf');
  assert.equal(vorKnopf(dok).getAttribute('aria-hidden'), 'true', 'Vorlesegeräte hören nichts');
  tag(dok, MONTAG);
  assert.equal(alle(dok, 'training-trenner').length, 0, 'eine Einheit: wie bisher');
  // Mit Ladehinweis: Hinweis, Linie, Knopf
  const t = artefakt();
  t.seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  t.seite.auswertungenSetzen({ zustand: 'fehler' });
  tag(t.dok, MITTWOCH);
  const kinder = training(t.dok).children;
  const i = kinder.indexOf(trainingKnopf(t.dok));
  assert.equal(kinder[i - 1].classList.contains('training-trenner'), true);
  assert.equal(kinder[i - 2].classList.contains('auswertung-fehler'), true);
});

// Spec 008, Teil 8-2: Eine selbst geholte Auswertung erscheint ohne Neuladen. Alle Werte erfunden.
const GEHOLT_SCHLUESSEL = `auswertung/${HEUTE}_erfunden-locker`;
const geholt = (coachStand = 'offen') => ({
  schema: 1, datum: HEUTE, einheitId: 'erfunden-locker', erstellt: '2026-12-31T08:00:00.000Z', titel: 'Lockerer Lauf',
  art: 'lauf', quelle: 'garmin', quelleId: '11111111111', coachStand, dauerSek: 2760, distanzM: 7100,
});

test('Spec 008: auswertungDazu zeigt die neue Auswertung sofort, eine ältere Antwort deckt sie nicht zu', () => {
  const { dok, seite, daten } = artefakt();
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  const ohneHeute = daten.auswertungen.filter((e) => !e.schluessel.endsWith(`${HEUTE}_erfunden-locker`));
  seite.auswertungenSetzen({ zustand: 'da', daten: ohneHeute });
  assert.equal(alle(dok, 'auswertung-knopf').length, 0, 'heute noch ohne Auswertung');
  seite.auswertungDazu({ schluessel: GEHOLT_SCHLUESSEL, daten: geholt() });
  assert.equal(alle(dok, 'auswertung-knopf').length, 1, 'ohne Neuladen');
  assert.deepEqual(sichtbareZahlen(dok).slice(0, 2), ['46 min', '7,1 km']);
  // Der Lader antwortet mit dem alten Stand (ohne die neue Auswertung): sie bleibt
  seite.auswertungenSetzen({ zustand: 'da', daten: ohneHeute });
  assert.equal(alle(dok, 'auswertung-knopf').length, 1);
  // Kommt sie mit dem Lader, gilt die geladene Fassung
  const geladen = { ...geholt('fertig'), distanzM: 7200 };
  seite.auswertungenSetzen({ zustand: 'da', daten: [...ohneHeute, { schluessel: GEHOLT_SCHLUESSEL, daten: geladen }] });
  assert.deepEqual(sichtbareZahlen(dok).slice(0, 2), ['46 min', '7,2 km']);
  seite.auswertungenSetzen({ zustand: 'da', daten: ohneHeute });
  assert.equal(alle(dok, 'auswertung-knopf').length, 0, 'danach zählt wieder nur das Geladene');
});

test('Spec 008: vor dem Laden der Auswertungen wird die geholte nur gemerkt; offenes Training wartet', () => {
  const { dok, seite, daten } = artefakt();
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  seite.auswertungDazu({ schluessel: GEHOLT_SCHLUESSEL, daten: geholt() });
  assert.equal(alle(dok, 'auswertung-knopf').length, 0, 'noch nichts geladen');
  const ohneHeute = daten.auswertungen.filter((e) => !e.schluessel.endsWith(`${HEUTE}_erfunden-locker`));
  seite.auswertungenSetzen({ zustand: 'da', daten: ohneHeute });
  assert.equal(alle(dok, 'auswertung-knopf').length, 1, 'mit dem ersten geladenen Stand');
  // Neue Auswertung, während das Training offen ist: wartet bis «Training schliessen»
  const { dok: dok2, seite: seite2 } = artefakt();
  seite2.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  seite2.auswertungenSetzen({ zustand: 'da', daten: ohneHeute });
  const trainingKnopf = () => training(dok2).finden((e) => e.getAttribute('data-fokus') === 'training')[0];
  trainingKnopf().click();
  trainingKnopf().focus();
  seite2.auswertungDazu({ schluessel: GEHOLT_SCHLUESSEL, daten: geholt() });
  assert.equal(alle(dok2, 'auswertung-knopf').length, 0, 'solange das Training offen ist');
  assert.equal(dok2.activeElement, trainingKnopf(), 'der Fokus bleibt');
  trainingKnopf().click();
  assert.equal(alle(dok2, 'auswertung-knopf').length, 1);
});
