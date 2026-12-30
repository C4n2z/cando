// Tests der Anzeige mit der DOM-Nachbildung aus test/hilfen/mini-dom.js.
// Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { datumLang } from '../src/datum.js';
import { diktatErstellen } from '../src/diktat.js';
import { rueckmeldungSpeichererErstellen } from '../src/rueckmeldungspeicher.js';
import { STARTGEWICHT_SATZ } from '../src/schritt.js';
import { startseiteAufbauen } from '../src/startseite.js';
import { testdatenErstellen } from '../src/testdaten.js';
import { FEHLER_TITEL, UNLESBAR_TITEL } from '../src/training.js';
import { FRAGEZEICHEN_SATZ } from '../src/zeile.js';
import { diktatNachbauen } from './hilfen/diktat-nachbau.js';
import { dokumentErstellen, kennungenAus } from './hilfen/mini-dom.js';

const geruest = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const HEUTE = '2026-12-31';

function aufbauen(daten = testdatenErstellen(HEUTE)) {
  const dok = dokumentErstellen(kennungenAus(geruest));
  startseiteAufbauen(dok, daten, HEUTE);
  return dok;
}

/** Erfundene Einheiten als Plan-Dokument, wie im Datenspeicher. */
const mitPlan = (einheiten, weiteres = {}) => ({ ...weiteres, plan: { schema: 1, einheiten } });
/** Text ohne geschützte Leerzeichen und Wortverbinder, zum Vergleichen. */
const lesbar = (text) => text.replaceAll('\u00a0', ' ').replaceAll('\u2060', '');

/** Knopf eines Tags, zum Beispiel tagIn(dok, '2026-12-31'). */
const tagIn = (dok, iso) => dok.getElementById('woche').children.find((t) => t.getAttribute('data-datum') === iso);

/** Text und Zustand des Kopfbereichs, um Änderungen zu erkennen. */
function kopfZustand(dok) {
  return ['datum', 'ring', 'ring-bogen', 'ring-zahl', 'empfehlung-einleitung', 'empfehlung-titel', 'empfehlung-satz']
    .map((id) => {
      const e = dok.getElementById(id);
      return [id, e.textContent, e.hidden, e.className, JSON.stringify([...e.attribute])];
    });
}

test('Kopfbereich zeigt Datum, Ring und Empfehlung aus den Testdaten', () => {
  const dok = aufbauen();
  assert.equal(dok.getElementById('datum').textContent, 'Donnerstag, 31. Dezember');
  assert.equal(dok.getElementById('ring').getAttribute('aria-label'), 'Tagesform 78 von 100');
  assert.equal(dok.getElementById('ring').classList.contains('ring--leer'), false);
  assert.equal(dok.getElementById('ring-bogen').getAttribute('stroke-dashoffset'), '22');
  assert.equal(dok.getElementById('ring-zahl').textContent, '78');
  assert.equal(dok.getElementById('empfehlung-einleitung').textContent, 'Heute kannst du');
  assert.equal(dok.getElementById('empfehlung-einleitung').hidden, false);
  assert.equal(dok.getElementById('empfehlung-titel').textContent, 'Durchziehen');
  assert.equal(dok.getElementById('empfehlung-satz').textContent, 'Du bist gut erholt und die Beine sind frisch.');
});

test('Ohne Tagesform: kein Bogen, keine Zahl, keine Empfehlung', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'ohne-tagesform'));
  assert.ok(dok.getElementById('ring').classList.contains('ring--leer'));
  assert.equal(dok.getElementById('ring-bogen').getAttribute('stroke-dashoffset'), '100');
  assert.equal(dok.getElementById('ring-zahl').textContent, 'Keine Daten');
  assert.equal(dok.getElementById('ring').getAttribute('aria-label'), 'Tagesform: keine Daten');
  assert.equal(dok.getElementById('empfehlung-einleitung').hidden, true);
  assert.equal(dok.getElementById('empfehlung-titel').textContent, 'Noch keine Tagesform');
  assert.match(dok.getElementById('empfehlung-satz').textContent, /sobald Schlaf- und Erholungsdaten da sind/);
});

test('Wert ohne gültige Empfehlung: Zahl im Ring, aber «Keine Empfehlung»', () => {
  const dok = aufbauen({ tagesform: { wert: 61, empfehlung: 'Erfunden', begruendung: 'Erfundener Satz.' } });
  assert.equal(dok.getElementById('ring-zahl').textContent, '61');
  assert.equal(dok.getElementById('empfehlung-einleitung').hidden, true);
  assert.equal(dok.getElementById('empfehlung-titel').textContent, 'Keine Empfehlung');
  assert.equal(dok.getElementById('empfehlung-satz').textContent, 'Dafür fehlen heute Angaben. Trainiere nach Gefühl.');
});

test('Ganz ohne Daten: die Seite baut sich trotzdem auf', () => {
  const dok = aufbauen(null);
  assert.equal(dok.getElementById('datum').textContent, 'Donnerstag, 31. Dezember');
  assert.equal(dok.getElementById('empfehlung-titel').textContent, 'Noch keine Tagesform');
});

test('Kriterium 1 und 2: sieben Knöpfe, heute ist gewählt und für Vorlesegeräte erkennbar', () => {
  const dok = aufbauen();
  const tage = dok.getElementById('woche').children;
  assert.equal(tage.length, 7);
  for (const t of tage) {
    assert.equal(t.tagName, 'BUTTON');
    assert.equal(t.type, 'button');
  }
  assert.deepEqual(tage.map((t) => t.getAttribute('aria-pressed')), ['false', 'false', 'false', 'true', 'false', 'false', 'false']);
  assert.equal(tagIn(dok, HEUTE).getAttribute('aria-current'), 'date');
  assert.match(tagIn(dok, HEUTE).textContent, /Donnerstag, heute, Locker/);
  assert.equal(tagIn(dok, '2026-12-28').getAttribute('aria-current'), null);
  assert.equal(dok.getElementById('tageszeile').textContent, 'Heute: Lockerer Lauf');
});

test('Kriterium 2 und 3: Tag wählen ändert Woche und Zeile, nicht den Kopfbereich', () => {
  const dok = aufbauen();
  const vorher = kopfZustand(dok);

  tagIn(dok, '2026-12-30').click();
  assert.equal(tagIn(dok, '2026-12-30').getAttribute('aria-pressed'), 'true');
  assert.equal(tagIn(dok, HEUTE).getAttribute('aria-pressed'), 'false');
  assert.equal(dok.getElementById('tageszeile').textContent, 'Mittwoch: HYROX-Kurs, Mobilität');
  assert.deepEqual(kopfZustand(dok), vorher);

  tagIn(dok, '2027-01-02').click();
  assert.match(tagIn(dok, '2027-01-02').textContent, /Ruhe/);
  assert.equal(dok.getElementById('tageszeile').textContent, 'Samstag: Ruhetag');
  assert.deepEqual(kopfZustand(dok), vorher);
});

test('Ohne Plan: kein «Ruhe», Vorlesetext «kein Plan» und ein Satz, was fehlt', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'ohne-plan'));
  for (const t of dok.getElementById('woche').children) {
    assert.doesNotMatch(t.textContent, /Ruhe/);
    assert.match(t.textContent, /kein Plan/);
  }
  assert.match(dok.getElementById('tageszeile').textContent, /^Noch kein Trainingsplan da./);
});

test('Kriterium 8: Werte erscheinen als Text, nie als HTML', () => {
  const boese = '<img src=x onerror=alert(1)>';
  const dok = aufbauen(mitPlan([{ datum: HEUTE, kurz: '<b>', titel: boese }], {
    tagesform: { wert: 50, empfehlung: 'Anpassen', begruendung: boese },
  }));
  assert.equal(dok.getElementById('empfehlung-satz').textContent, boese);
  assert.match(tagIn(dok, HEUTE).textContent, /<b>/);
  assert.equal(dok.getElementById('tageszeile').textContent, `Heute: ${boese}`);
});

test('Kriterium 8: kein Code in src/ setzt HTML ein', () => {
  const ordner = new URL('../src/', import.meta.url);
  for (const datei of readdirSync(ordner).filter((d) => d.endsWith('.js'))) {
    const code = readFileSync(new URL(datei, ordner), 'utf8');
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment/, datei);
  }
});

/** Elemente im Trainingsbereich mit dieser Klasse. */
const imTraining = (dok, klasse) => dok.getElementById('training').finden((e) => e.classList.contains(klasse));
const hauptknopf = (dok) => imTraining(dok, 'hauptknopf')[0];
const schritteBereich = (dok) => imTraining(dok, 'schritte')[0];

/** Sichtbarer Text ohne die Teile nur für Vorlesegeräte. */
const sichtbarTief = (e) => lesbar(e.kinder.map((k) => {
  if (!k.classList) return k.textContent;
  return k.classList.contains('nur-vorlesen') ? '' : sichtbarTief(k);
}).join(''));

/** Eine Zeile (Spec 005) als einfaches Objekt: Name, Vorlesetext, km/h, ruhige Angaben, Menge, Gewicht. */
function zeileLesen(li) {
  const teil = (klasse) => li.finden((e) => e.classList.contains(klasse))[0];
  // Zahl und kleine Einheit stehen als zwei Stücke da, hier mit Leerzeichen dazwischen
  const wert = (e) => (e ? lesbar(e.kinder.map((k) => k.textContent).join(' ')) : '');
  return {
    name: sichtbarTief(teil('zeile-name')),
    vorlesen: lesbar(teil('zeile-name').textContent),
    tempo: teil('zeile-tempo') ? lesbar(teil('zeile-tempo').textContent) : null,
    ruhig: stueckeIn(teil('zeile-unten')),
    menge: wert(teil('zeile-menge')),
    gewicht: wert(teil('gewicht-zahl')),
    zusatz: teil('gewicht-zusatz')?.textContent ?? null,
  };
}

/** Ruhige Stücke in einem Element, zum Beispiel unter dem Kopf eines Rahmens. */
const stueckeIn = (e) => (e ? e.finden((k) => k.classList.contains('ruhig-stueck')).map((k) => lesbar(k.textContent)) : []);

/** Satz zum «?» mit dem Satz zum Startgewicht, wie er einmal pro Einheit steht. */
const fragezeichenSatz = (startgewicht = STARTGEWICHT_SATZ) => `${FRAGEZEICHEN_SATZ} ${startgewicht}`;

test('Training heute: Tag, Titel, geschätzte Dauer, kein Zustand, Knopf zu', () => {
  const dok = aufbauen();
  assert.equal(imTraining(dok, 'training-tag')[0].textContent, 'Heute');
  assert.deepEqual(imTraining(dok, 'training-titel').map((e) => e.textContent), ['Lockerer Lauf']);
  assert.equal(imTraining(dok, 'einheit-dauer')[0].textContent, 'ca. 45 min (geschätzt)');
  assert.equal(imTraining(dok, 'etikett').length, 0, 'heute steht kein Zustand');
  const knopf = hauptknopf(dok);
  assert.equal(knopf.tagName, 'BUTTON');
  assert.equal(knopf.type, 'button');
  assert.equal(knopf.textContent, 'Training ansehen');
  assert.equal(knopf.getAttribute('aria-expanded'), 'false');
  assert.equal(knopf.getAttribute('aria-controls'), schritteBereich(dok).id);
  assert.equal(schritteBereich(dok).hidden, true);
});

test('Training ansehen klappt die Schritte auf und wieder zu', () => {
  const dok = aufbauen();
  hauptknopf(dok).click();
  assert.equal(hauptknopf(dok).textContent, 'Training schliessen');
  assert.equal(hauptknopf(dok).getAttribute('aria-expanded'), 'true');
  assert.equal(schritteBereich(dok).hidden, false);
  assert.deepEqual(imTraining(dok, 'zeile').map(zeileLesen), [{
    name: 'Ruhig laufen, du kannst dabei sprechen',
    vorlesen: 'Ruhig laufen, du kannst dabei sprechen: 45 min',
    tempo: 'ca. 10,0–10,6 km/h',
    ruhig: ['ca. 5:40–6:00/km', 'Puls 130–145 bpm'],
    menge: '45 min',
    gewicht: '',
    zusatz: null,
  }]);

  hauptknopf(dok).click();
  assert.equal(hauptknopf(dok).textContent, 'Training ansehen');
  assert.equal(hauptknopf(dok).getAttribute('aria-expanded'), 'false');
  assert.equal(schritteBereich(dok).hidden, true);
});

test('Tageswechsel klappt das Training wieder zu', () => {
  const dok = aufbauen();
  hauptknopf(dok).click();
  tagIn(dok, '2026-12-28').click();
  assert.equal(hauptknopf(dok).textContent, 'Training ansehen');
  assert.equal(schritteBereich(dok).hidden, true);
  tagIn(dok, HEUTE).click();
  assert.equal(schritteBereich(dok).hidden, true);
});

test('Kriterium 3: Auf- und Zuklappen ändert den Kopfbereich nicht', () => {
  const dok = aufbauen();
  const vorher = kopfZustand(dok);
  hauptknopf(dok).click();
  assert.deepEqual(kopfZustand(dok), vorher);
  tagIn(dok, '2026-12-30').click();
  hauptknopf(dok).click();
  assert.deepEqual(kopfZustand(dok), vorher);
});

test('Kriterium 4: zwei Einheiten untereinander mit Zustand, ein Knopf, Schritte nach Einheit', () => {
  const dok = aufbauen();
  tagIn(dok, '2026-12-30').click();
  assert.equal(imTraining(dok, 'training-tag')[0].textContent, 'Mittwoch');
  assert.deepEqual(imTraining(dok, 'training-titel').map((e) => e.textContent), ['HYROX-Kurs', 'Mobilität']);
  assert.deepEqual(imTraining(dok, 'etikett').map((e) => [e.className, e.textContent]), [
    ['etikett etikett--erledigt', 'Erledigt'],
    ['etikett etikett--ausgelassen', 'Ausgelassen'],
  ]);
  assert.equal(imTraining(dok, 'hauptknopf').length, 1);
  hauptknopf(dok).click();
  assert.deepEqual(imTraining(dok, 'schritte-titel').map((e) => e.textContent), ['HYROX-Kurs', 'Mobilität']);
  assert.equal(imTraining(dok, 'schritte-liste').length, 2);
});

test('Kriterium 4: kommender Tag «Geplant», vergangener ohne Angabe «Keine Daten»', () => {
  const dok = aufbauen();
  tagIn(dok, '2027-01-01').click();
  assert.deepEqual(imTraining(dok, 'etikett').map((e) => [e.className, e.textContent]), [['etikett etikett--geplant', 'Geplant']]);

  const ohne = aufbauen(testdatenErstellen(HEUTE, 'ohne-zustand'));
  tagIn(ohne, '2026-12-28').click();
  assert.deepEqual(imTraining(ohne, 'etikett').map((e) => [e.className, e.textContent]), [['etikett etikett--unbekannt', 'Keine Daten']]);
});

test('Ruhetag: «Ruhetag» und kein Knopf', () => {
  const dok = aufbauen();
  tagIn(dok, '2027-01-02').click();
  assert.equal(imTraining(dok, 'training-tag')[0].textContent, 'Samstag');
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, 'Ruhetag');
  assert.equal(imTraining(dok, 'training-satz')[0].textContent, 'Kein Training geplant.');
  assert.equal(dok.getElementById('training').finden((e) => e.tagName === 'BUTTON').length, 0);
});

test('Ohne Plan: Titel und kurzer Satz, kein Knopf', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'ohne-plan'));
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, 'Noch kein Plan da');
  assert.equal(imTraining(dok, 'training-satz')[0].textContent, 'Er erscheint hier, sobald er eingerichtet ist.');
  assert.equal(dok.getElementById('training').finden((e) => e.tagName === 'BUTTON').length, 0);
});

test('Einheit ohne Schritte: kein Knopf ins Leere, direkt sichtbar, was fehlt', () => {
  const dok = aufbauen(mitPlan([{ datum: HEUTE, titel: 'Erfundene Einheit', dauerMin: 30 }]));
  assert.equal(dok.getElementById('training').finden((e) => e.tagName === 'BUTTON').length, 0);
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, 'Erfundene Einheit');
  assert.equal(imTraining(dok, 'einheit-dauer')[0].textContent, 'ca. 30 min (geschätzt)');
  const info = imTraining(dok, 'info');
  assert.equal(info.length, 1);
  assert.equal(info[0].textContent, 'Für diese Einheit sind noch keine Schritte da. Frag Claude im Chat danach.');
  assert.equal(info[0].hidden, false);
  // Auch der Testfall «ohne-schritte»: jede Einheit am Mittwoch bekommt den Satz
  const ohne = aufbauen(testdatenErstellen(HEUTE, 'ohne-schritte'));
  tagIn(ohne, '2026-12-30').click();
  assert.equal(imTraining(ohne, 'info').length, 2);
  // Jeder Satz steht im Block seiner Einheit, unter deren Titel
  const bloecke = imTraining(ohne, 'einheit');
  assert.equal(bloecke.length, 2);
  assert.ok(bloecke.every((b) => b.children.at(-1).classList.contains('info')));
  assert.equal(imTraining(ohne, 'hauptknopf').length, 0);
});

test('Testfall «gemischt»: am Mittwoch Knopf, der Kurs mit Schritten, die Mobilität sagt, was fehlt', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'gemischt'));
  tagIn(dok, '2026-12-30').click();
  assert.equal(imTraining(dok, 'hauptknopf').length, 1);
  hauptknopf(dok).click();
  const einheiten = imTraining(dok, 'schritte-einheit');
  assert.equal(einheiten.length, 2);
  assert.ok(einheiten[0].finden((k) => k.classList.contains('zeile')).length > 0);
  assert.equal(einheiten[1].finden((k) => k.classList.contains('info'))[0].textContent,
    'Für diese Einheit sind noch keine Schritte da. Frag Claude im Chat danach.');
});

test('Gemischter Tag: Knopf bleibt, die Einheit ohne Schritte sagt es aufgeklappt', () => {
  const dok = aufbauen(mitPlan([
    { datum: HEUTE, titel: 'Erfundene Einheit A', schritte: [{ text: 'Erfundener Schritt', dauerMin: 5 }] },
    { datum: HEUTE, titel: 'Erfundene Einheit B', warum: 'Erfundener Grund.' },
  ]));
  assert.equal(imTraining(dok, 'hauptknopf').length, 1);
  hauptknopf(dok).click();
  const einheiten = imTraining(dok, 'schritte-einheit');
  assert.deepEqual(einheiten.map((e) => e.finden((k) => k.classList.contains('schritte-titel'))[0].textContent),
    ['Erfundene Einheit A', 'Erfundene Einheit B']);
  assert.equal(einheiten[0].finden((k) => k.classList.contains('info')).length, 0);
  assert.match(einheiten[1].textContent, /noch keine Schritte da/);
  assert.equal(einheiten[1].finden((k) => k.classList.contains('warum-knopf')).length, 1, '«Warum?» bleibt');
  // Vorlesegeräte hören, zu welcher Einheit «Warum?» gehört
  assert.equal(imTraining(dok, 'warum-knopf')[0].textContent, 'Warum? Erfundene Einheit B');
});

test('Schritte im Detail: Schwellenlauf mit Pace, km/h und Steigung gross (Kriterium 4)', () => {
  const dok = aufbauen();
  tagIn(dok, '2026-12-28').click();
  hauptknopf(dok).click();
  const zeilen = imTraining(dok, 'zeile');
  assert.equal(zeilen.length, 3);
  const tempo = zeileLesen(zeilen[1]);
  assert.equal(tempo.menge, '3 × 3 km');
  // km/h gross unter dem Namen, darunter ruhig Pace und Steigung (Kriterium 3)
  assert.equal(tempo.tempo, '12,4–12,6 km/h');
  assert.deepEqual(tempo.ruhig, ['4:45–4:50/km', '1 % Steigung', 'Anstrengung 7–8 von 10', 'Pause 3 min, locker traben']);
  assert.equal(tempo.vorlesen, 'Schwellentempo: 3 Runden mit 3 km');
  // Kein Stück beginnt oder endet mit «·», den Punkt zeichnet stil.css
  assert.ok(tempo.ruhig.every((s) => !s.startsWith('·') && !s.endsWith('·')));
  assert.doesNotMatch(sichtbarTief(zeilen[1]), /·/);
  // Zahl und Einheit bleiben zusammen: geschützte Leerzeichen
  assert.equal(zeilen[1].finden((k) => k.classList.contains('zeile-menge'))[0].textContent, '3 × 3 km');
  assert.equal(zeilen[1].finden((k) => k.classList.contains('zeile-tempo'))[0].textContent, '12,4⁠–⁠12,6 km/h');
  assert.equal(imTraining(dok, 'schritte-liste')[0].getAttribute('role'), 'list');
});

test('Kraft: unbekanntes Gewicht ohne Zahl, Startgewicht-Satz genau einmal, «pro Hand» (Kriterium 5)', () => {
  const dok = aufbauen();
  tagIn(dok, '2026-12-29').click();
  hauptknopf(dok).click();
  // In der Gewichtsspalte «?», vorgelesen «Gewicht noch nicht bekannt»
  assert.deepEqual(imTraining(dok, 'gewicht-zahl--unbekannt').map((e) => e.textContent), ['?']);
  assert.doesNotMatch(lesbar(dok.getElementById('training').textContent), /\b0\s?kg/);
  const zeilen = imTraining(dok, 'zeile');
  const rudern = zeileLesen(zeilen[1]);
  assert.equal(rudern.menge, '4 × 8–10 Wdh.');
  assert.equal(rudern.gewicht, '?');
  assert.equal(rudern.vorlesen, 'Rudern am Kabel: 4 Runden mit 8 bis 10 Wiederholungen, Gewicht noch nicht bekannt');
  const saetze = imTraining(dok, 'info');
  assert.deepEqual(saetze.map((e) => e.textContent), [fragezeichenSatz()]);
  assert.equal(saetze[0].textContent,
    '? heisst: Gewicht noch nicht bekannt. Beginne leicht und steigere, bis noch 2 saubere Wiederholungen möglich wären. '
    + 'Dieses Gewicht ist dein Startwert.');
  // Der Satz steht bei der Zeile mit dem unbekannten Gewicht
  assert.ok(zeilen[1].children.some((k) => k.classList.contains('info')));
  // Zwei Gewichte: «32 kg», darunter ruhig «pro Hand»
  const carry = zeileLesen(zeilen[3]);
  assert.deepEqual([carry.menge, carry.gewicht, carry.zusatz, carry.ruhig[0]], ['4 × 40 m', '32 kg', 'pro Hand', 'Pro']);
  assert.equal(carry.vorlesen, 'Farmer’s Carry: 4 Runden mit 40 m, 32 kg pro Hand');
});

test('Startgewicht-Satz einmal pro Einheit, auch bei mehreren unbekannten Gewichten und in Teilen', () => {
  const unbekannt = { gewicht: { kg: null } };
  const dok = aufbauen(mitPlan([
    { datum: HEUTE, titel: 'Erfunden A', schritte: [{ text: 'A1', ...unbekannt }, { text: 'A2', ...unbekannt }] },
    { datum: HEUTE, titel: 'Erfunden B', schritte: [{ text: 'B1', runden: 2, teile: [{ text: 'B1a', ...unbekannt }] }] },
  ]));
  hauptknopf(dok).click();
  assert.equal(imTraining(dok, 'info').length, 2);
  // Je Einheit genau ein Schritt mit dem Satz: bei A die erste Zeile, bei B der Rahmen
  const mitSatz = imTraining(dok, 'schritte-liste')
    .map((ol) => ol.children.filter((li) => li.children.some((k) => k.classList.contains('info'))));
  assert.deepEqual(mitSatz.map((lis) => lis.map((li) => li.className)), [['zeile'], ['rahmen']]);
  assert.equal(zeileLesen(mitSatz[0][0]).name, 'A1');
  // Im Rahmen steht der Satz als Letztes
  assert.ok(mitSatz[1][0].children.at(-1).classList.contains('info'));
});

test('Startgewicht-Satz nimmt den oberen Wert der Reserve (Entscheid von Can)', () => {
  const satz = (schritte) => {
    const dok = aufbauen(mitPlan([{ datum: HEUTE, titel: 'Erfunden', schritte }]));
    hauptknopf(dok).click();
    return imTraining(dok, 'info').map((e) => e.textContent);
  };
  const unbekannt = { gewicht: { kg: null } };
  // Deload: 3–4 in Reserve ergibt «noch 4», passend zur Reserve-Zeile
  assert.deepEqual(satz([{ text: 'Erfunden', ...unbekannt, reserve: { von: 3, bis: 4 } }]),
    [fragezeichenSatz('Beginne leicht und steigere, bis noch 4 saubere Wiederholungen möglich wären. Dieses Gewicht ist dein Startwert.')]);
  assert.deepEqual(satz([{ text: 'Erfunden', ...unbekannt, reserve: { von: 1 } }]),
    [fragezeichenSatz('Beginne leicht und steigere, bis noch 1 saubere Wiederholung möglich wäre. Dieses Gewicht ist dein Startwert.')]);
  assert.deepEqual(satz([{ text: 'Erfunden', ...unbekannt }]), [fragezeichenSatz()], 'ohne Reserve bleibt 2');
  // Gewicht fehlt nur in einem Teil: dessen Reserve, sonst die des Schritts
  assert.match(satz([{ text: 'Runde', runden: 3, teile: [{ text: 'Teil', ...unbekannt, reserve: { von: 3, bis: 4 } }] }])[0], /noch 4 saubere/);
  assert.match(satz([{ text: 'Runde', runden: 3, reserve: { von: 3, bis: 4 }, teile: [{ text: 'Teil', ...unbekannt }] }])[0], /noch 4 saubere/);
});

test('Runde mit Teilen: roter Rahmen, Kopf mit Runden und Pause, Teile als Zeilen', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'runde-mit-teilen'));
  tagIn(dok, '2026-12-30').click();
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, 'Stationen ohne Kurs');
  hauptknopf(dok).click();
  const [rahmen] = imTraining(dok, 'rahmen');
  const teil = (klasse) => rahmen.finden((e) => e.classList.contains(klasse))[0];
  assert.equal(lesbar(teil('rahmen-titel').textContent), '4 Runden');
  assert.equal(lesbar(teil('rahmen-pause').textContent), 'Pause 2 min');
  assert.deepEqual(stueckeIn(teil('rahmen-unterkopf')), ['Runde mit Stationen']);
  const teile = teil('rahmen-teile');
  assert.equal(teile.tagName, 'UL');
  assert.equal(teile.getAttribute('role'), 'list');
  assert.deepEqual(teile.children.map((li) => {
    const z = zeileLesen(li);
    return [z.name, z.tempo, z.menge, z.gewicht, z.ruhig];
  }), [
    ['Laufen', 'ca. 11,4–12,0 km/h', '1 km', '', ['ca. 5:00–5:15/km']],
    ['Wall Balls', null, '20 Wdh.', '9 kg', ['Pro']],
    ['Sandbag Lunges', null, '20 m', '30 kg', ['Pro']],
  ]);
  assert.ok(teile.children.every((t) => t.classList.contains('zeile')));
  // Anstrengung des Schritts steht ruhig unten im Rahmen
  assert.deepEqual(stueckeIn(teil('rahmen-unten')), ['Anstrengung 7 von 10']);
});

test('Testfall «lange-stufe»: lange Stufe als eigenes Stück, unbekanntes Gewicht im Teil, Satz einmal', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'lange-stufe'));
  tagIn(dok, '2026-12-30').click();
  hauptknopf(dok).click();
  const stuecke = imTraining(dok, 'ruhig-stueck').map((e) => lesbar(e.textContent));
  assert.ok(stuecke.includes('Erfunden: Pro, alternativ Open mit leichterem Ball'));
  assert.deepEqual(imTraining(dok, 'gewicht-zahl--unbekannt').map((e) => e.textContent), ['?']);
  assert.deepEqual(imTraining(dok, 'info').map((e) => e.textContent), [fragezeichenSatz()]);
  // Der Satz steht als Letztes im Rahmen
  assert.ok(imTraining(dok, 'rahmen')[0].children.at(-1).classList.contains('info'));
});

test('«Warum?»: zu, auf, Satz, sichere Links, Herkunft; Tageswechsel klappt es zu', () => {
  const dok = aufbauen();
  tagIn(dok, '2026-12-28').click();
  hauptknopf(dok).click();
  const knopf = imTraining(dok, 'warum-knopf')[0];
  const inhalt = imTraining(dok, 'warum-inhalt')[0];
  assert.equal(knopf.tagName, 'BUTTON');
  assert.equal(knopf.type, 'button');
  assert.equal(knopf.textContent, 'Warum?', 'eine Einheit: kein Titel dazu');
  assert.equal(knopf.getAttribute('aria-controls'), inhalt.id);
  assert.equal(knopf.getAttribute('aria-expanded'), 'false');
  assert.equal(inhalt.hidden, true);
  knopf.click();
  assert.equal(knopf.getAttribute('aria-expanded'), 'true');
  assert.equal(inhalt.hidden, false);
  assert.match(imTraining(dok, 'warum-satz')[0].textContent, /^Erfundene Begründung/);
  const links = imTraining(dok, 'quelle-link');
  assert.equal(links.length, 1);
  assert.equal(links[0].tagName, 'A');
  assert.equal(links[0].getAttribute('href'), 'https:' + '//example.org/schwelle');
  assert.equal(links[0].getAttribute('rel'), 'noopener noreferrer');
  assert.equal(links[0].getAttribute('target'), '_blank');
  assert.deepEqual(imTraining(dok, 'quelle-text').map((e) => e.textContent), ['Erfundene Quelle ohne sichere Adresse']);
  assert.deepEqual(imTraining(dok, 'warum-herkunft').map((e) => e.textContent), ['Plan von CanDo']);
  knopf.click();
  assert.equal(inhalt.hidden, true);

  knopf.click();
  tagIn(dok, '2027-01-01').click();
  hauptknopf(dok).click();
  assert.equal(imTraining(dok, 'warum-inhalt')[0].hidden, true);
  assert.deepEqual(imTraining(dok, 'warum-herkunft').map((e) => e.textContent), ['Vorschlag von athletedata, von CanDo geprüft']);
});

test('«Warum?»: ohne Herkunft keine Herkunftszeile, ohne Satz kein Knopf', () => {
  const dok = aufbauen(mitPlan([
    { datum: HEUTE, titel: 'Erfunden A', warum: 'Erfundener Grund.', schritte: [{ text: 'Erfunden', dauerMin: 5 }] },
    { datum: HEUTE, titel: 'Erfunden B', herkunft: 'cando', schritte: [{ text: 'Erfunden', dauerMin: 5 }] },
  ]));
  hauptknopf(dok).click();
  assert.equal(imTraining(dok, 'warum-knopf').length, 1);
  assert.equal(imTraining(dok, 'warum-herkunft').length, 0);
});

test('Kriterium 8: «javascript:» und andere unsichere Adressen werden nie ein Link', () => {
  const unsicher = ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', 'http:' + '//example.org/x', '//example.org/x'];
  const dok = aufbauen(mitPlan([{
    datum: HEUTE,
    titel: 'Erfunden',
    warum: '<b>Erfundener Grund</b>',
    quellen: unsicher.map((url) => ({ text: `Erfunden ${url}`, url })),
    schritte: [{ text: 'Erfunden', dauerMin: 5 }],
  }]));
  hauptknopf(dok).click();
  imTraining(dok, 'warum-knopf')[0].click();
  assert.equal(dok.getElementById('training').finden((e) => e.tagName === 'A').length, 0);
  assert.equal(imTraining(dok, 'quelle-text').length, unsicher.length);
  assert.equal(imTraining(dok, 'warum-satz')[0].textContent, '<b>Erfundener Grund</b>');
});

test('Plan zu neu: Satz der Spec statt «Noch kein Plan da», keine Kurzwörter', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'zu-neu'));
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, 'Neuere App nötig');
  assert.deepEqual(imTraining(dok, 'training-satz').map((e) => e.textContent),
    ['Dieser Plan braucht eine neuere Version der App.', 'Bitte Claude im Chat, CanDo zu aktualisieren.']);
  assert.equal(dok.getElementById('tageszeile').textContent, 'Dieser Plan braucht eine neuere Version der App.');
  assert.match(tagIn(dok, HEUTE).textContent, /kein Plan/);
  assert.equal(dok.getElementById('training').finden((e) => e.tagName === 'BUTTON').length, 0);
});

test('Kriterium 8: Titel und Schritte im Training bleiben Text', () => {
  const boese = '<img src=x onerror=alert(1)>';
  const dok = aufbauen(mitPlan([{
    datum: HEUTE, titel: boese, dauerMin: 30, schritte: [{ text: boese, dauerMin: 5, hinweis: boese, teile: [{ text: boese }] }],
  }]));
  hauptknopf(dok).click();
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, boese);
  // Schritt mit Teil ohne Runden: der Name steht gross im Kopf des Rahmens
  assert.equal(imTraining(dok, 'rahmen-titel')[0].textContent, boese);
  assert.deepEqual(imTraining(dok, 'zeile-name').map((e) => e.textContent), [boese]);
  assert.deepEqual(stueckeIn(imTraining(dok, 'rahmen-unten')[0]), [boese]);
});

test('Startseite liest den geprüften Plan: ungültige Werte fallen weg, der Rest erscheint (Kriterium 6)', () => {
  const dok = aufbauen(mitPlan([
    'kaputt',
    { datum: HEUTE, titel: 'Erfundener Lauf', schritte: [{ text: 'Erfunden', dauerMin: 'lang', pace: { vonSek: 285, bisSek: 290 } }] },
    { datum: '2027-01-11', titel: 'Erfunden, andere Woche' },
  ]));
  assert.deepEqual(imTraining(dok, 'training-titel').map((e) => e.textContent), ['Erfundener Lauf']);
  hauptknopf(dok).click();
  const [zeile] = imTraining(dok, 'zeile').map(zeileLesen);
  assert.deepEqual([zeile.tempo, zeile.ruhig, zeile.menge], ['12,4–12,6 km/h', ['4:45–4:50/km'], '']);
});

/** Die Karten als einfache Liste: Kennung, Name, Wert, Balken, Satz, Stand. */
function kartenIn(dok) {
  return dok.getElementById('karten').children.map((li) => {
    const teil = (klasse) => li.finden((e) => e.classList.contains(klasse))[0];
    return {
      kennung: li.getAttribute('data-karte'),
      name: teil('karte-name').textContent,
      wert: teil('karte-wert').textContent,
      leer: teil('karte-wert').classList.contains('karte-wert--leer'),
      balken: teil('balken-fuellung')?.style.width ?? null,
      balkenVersteckt: teil('balken')?.getAttribute('aria-hidden') ?? null,
      satz: teil('karte-einordnung').textContent,
      stand: teil('karte-stand')?.textContent ?? null,
    };
  });
}

test('Spec §4: die ersten vier Karten mit Name, Wert, Balken, Satz und Stand', () => {
  const karten = kartenIn(aufbauen());
  assert.deepEqual(karten.map((k) => k.kennung), ['rennzeit', 'schlaf', 'essen', 'letzte-woche']);
  assert.deepEqual(karten[0], {
    kennung: 'rennzeit',
    name: 'Rennzeit (geschätzt)',
    wert: '1:12–1:15 h',
    leer: false,
    balken: '85%',
    balkenVersteckt: 'true',
    satz: 'Ziel 1:10 h',
    stand: 'Stand: heute',
  });
  assert.equal(karten[2].wert, "1'840 von 2'900 kcal");
  assert.equal(karten[2].balken, '63%');
  assert.equal(karten[3].wert, '8,3 von 8,5 h');
  assert.equal(karten[3].stand, null);
});

test('Kriterium 6: fehlender Wert zeigt «Noch keine Daten», keinen Balken und keinen Stand', () => {
  const karten = kartenIn(aufbauen(testdatenErstellen(HEUTE, 'ohne-kartenwerte')));
  for (const k of [karten[1], karten[2]]) {
    assert.equal(k.wert, 'Noch keine Daten');
    assert.equal(k.leer, true);
    assert.equal(k.balken, null);
    assert.equal(k.stand, null);
    assert.match(k.satz, /fehl/);
    assert.doesNotMatch(k.wert, /\b0\b/);
  }
  assert.match(karten[1].satz, /Trag die Uhr in der Nacht/);
});

test('Ohne Kartendaten: die Seite baut sich auf, jede Karte sagt, was fehlt', () => {
  const karten = kartenIn(aufbauen({ tagesform: null, plan: null }));
  assert.equal(karten.length, 4);
  assert.ok(karten.every((k) => k.wert === 'Noch keine Daten' && k.balken === null));
});

test('Kriterium 3: Karten ändern sich beim Tageswechsel und beim Aufklappen nicht', () => {
  const dok = aufbauen();
  const vorher = JSON.stringify(kartenIn(dok));
  const liste = dok.getElementById('karten').children;
  for (const iso of ['2026-12-28', '2027-01-02', '2027-01-03']) {
    tagIn(dok, iso).click();
    dok.getElementById('training').finden((e) => e.classList.contains('hauptknopf'))[0]?.click();
  }
  assert.equal(JSON.stringify(kartenIn(dok)), vorher);
  assert.ok(dok.getElementById('karten').children.every((li, i) => li === liste[i]), 'Karten wurden neu gebaut');
});

test('Kriterium 8: Werte der Karten erscheinen als Text, nie als HTML', () => {
  const boese = '<img src=x onerror=alert(1)>';
  const karten = kartenIn(aufbauen({
    karten: { rennzeit: { vonMin: 72, bisMin: 75, anteil: 85, satz: boese, datum: boese } },
  }));
  assert.equal(karten[0].satz, boese);
  assert.equal(karten[0].stand, 'Stand: unbekannt');
});

// «Kurs fällt aus?» (Spec 004, Abschnitt 5, Kriterium 7). Heute ist hier Mittwoch, der Tag mit dem Kurs.
const MI = '2026-12-30';
function aufbauenAm(heute, daten = testdatenErstellen(heute)) {
  const dok = dokumentErstellen(kennungenAus(geruest));
  startseiteAufbauen(dok, daten, heute);
  return dok;
}
const ausweichKnoepfe = (dok) => imTraining(dok, 'ausweich-knopf');
/** Sichtbarer Text eines Knopfs, ohne den Zusatz für Vorlesegeräte. */
const sichtbar = (e) => e.kinder.filter((k) => !k.classList?.contains('nur-vorlesen')).map((k) => k.textContent).join('');
const wocheZustand = (dok) => JSON.stringify(dok.getElementById('woche').children.map((t) => [t.textContent, [...t.attribute]]));

test('Kurs fällt aus: hin und zurück, Kopf und Woche bleiben (Kriterium 7)', () => {
  const dok = aufbauenAm(MI);
  const kopfVorher = kopfZustand(dok);
  const wocheVorher = wocheZustand(dok);
  assert.deepEqual(imTraining(dok, 'training-titel').map((e) => e.textContent), ['HYROX-Kurs', 'Mobilität']);
  const [knopf] = ausweichKnoepfe(dok);
  assert.equal(ausweichKnoepfe(dok).length, 1, 'nur der Kurs hat ein Ausweichtraining');
  assert.equal(knopf.tagName, 'BUTTON');
  assert.equal(knopf.type, 'button');
  assert.equal(sichtbar(knopf), 'Kurs fällt aus?');
  assert.equal(knopf.textContent, 'Kurs fällt aus? HYROX-Kurs: Ersatztraining zeigen', 'Vorlesegeräte hören, was passiert');
  assert.equal(imTraining(dok, 'hauptknopf').length, 1, 'eine Hauptaktion bleibt');

  knopf.click();
  assert.deepEqual(imTraining(dok, 'training-titel').map((e) => e.textContent), ['Stationen ohne Kurs', 'Mobilität']);
  const [block] = imTraining(dok, 'einheit');
  assert.deepEqual(block.children.map((k) => k.className),
    ['training-titel', 'einheit-statt', 'einheit-zeile', 'ausweich-knopf'], '«Statt» direkt nach dem Titel, Knopf zuletzt');
  assert.equal(imTraining(dok, 'einheit-statt')[0].textContent, 'Statt HYROX-Kurs');
  assert.equal(imTraining(dok, 'einheit-dauer')[0].textContent, 'ca. 55 min (geschätzt)');
  const [zurueck] = ausweichKnoepfe(dok);
  assert.equal(sichtbar(zurueck), 'Zurück zum Kurs');
  assert.equal(zurueck.textContent, 'Zurück zum Kurs. Stationen ohne Kurs: Kurstraining zeigen');
  assert.equal(dok.activeElement, zurueck, 'Fokus auf dem neuen Knopf');
  assert.equal(dok.getElementById('tageszeile').textContent, 'Heute: Stationen ohne Kurs, Mobilität');
  assert.deepEqual(kopfZustand(dok), kopfVorher);
  assert.equal(wocheZustand(dok), wocheVorher);

  zurueck.click();
  assert.deepEqual(imTraining(dok, 'training-titel').map((e) => e.textContent), ['HYROX-Kurs', 'Mobilität']);
  assert.equal(imTraining(dok, 'einheit-statt').length, 0);
  assert.equal(sichtbar(ausweichKnoepfe(dok)[0]), 'Kurs fällt aus?');
  assert.equal(dok.activeElement, ausweichKnoepfe(dok)[0]);
  assert.equal(dok.getElementById('tageszeile').textContent, 'Heute: HYROX-Kurs, Mobilität');
  assert.deepEqual(kopfZustand(dok), kopfVorher);
  assert.equal(wocheZustand(dok), wocheVorher);
});

test('Kurs fällt aus: offene Schritte bleiben offen und zeigen das Ausweichtraining', () => {
  const dok = aufbauenAm(MI);
  hauptknopf(dok).click();
  ausweichKnoepfe(dok)[0].click();
  assert.equal(schritteBereich(dok).hidden, false);
  assert.equal(hauptknopf(dok).textContent, 'Training schliessen');
  assert.equal(hauptknopf(dok).getAttribute('aria-expanded'), 'true');
  assert.ok(imTraining(dok, 'rahmen-teile').length === 1, 'Runde mit Teilen ist da');
  assert.deepEqual(stueckeIn(imTraining(dok, 'rahmen-unterkopf')[0]), ['Runde mit Stationen']);
  // Zugeklappt bleibt zugeklappt
  hauptknopf(dok).click();
  ausweichKnoepfe(dok)[0].click();
  assert.equal(schritteBereich(dok).hidden, true);
  assert.equal(hauptknopf(dok).textContent, 'Training ansehen');
  assert.equal(hauptknopf(dok).getAttribute('aria-expanded'), 'false');
});

test('Kurs fällt aus: die Wahl bleibt beim Tageswechsel, nicht an vergangenen Tagen', () => {
  const dok = aufbauenAm(MI);
  ausweichKnoepfe(dok)[0].click();
  tagIn(dok, '2026-12-31').click();
  assert.equal(ausweichKnoepfe(dok).length, 0, 'Donnerstag hat keinen Kurs');
  tagIn(dok, MI).click();
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, 'Stationen ohne Kurs');
  // Am Donnerstag ist der Mittwoch vorbei: kein Knopf, der Kurs steht da
  const spaeter = aufbauenAm(HEUTE);
  tagIn(spaeter, MI).click();
  assert.equal(ausweichKnoepfe(spaeter).length, 0);
  assert.equal(imTraining(spaeter, 'training-titel')[0].textContent, 'HYROX-Kurs');
  // An einem kommenden Tag steht der Knopf mit dem Etikett «Geplant»
  const vorher = aufbauenAm('2026-12-29');
  tagIn(vorher, MI).click();
  assert.equal(ausweichKnoepfe(vorher).length, 1);
  assert.equal(imTraining(vorher, 'etikett')[0].textContent, 'Geplant');
});

test('Kurs ohne Schritte: Satz vor dem Knopf, nach dem Wechsel erscheint «Training ansehen»', () => {
  const kurs = { id: 'erfunden-kurs', datum: MI, art: 'kurs', titel: 'Erfundener Kurs', dauerMin: 60 };
  const ausweich = { titel: 'Erfundener Ersatz', dauerMin: 40, schritte: [{ text: 'Erfundener Schritt', dauerMin: 40 }] };
  const ohneKnopf = aufbauenAm(MI, mitPlan([kurs]));
  assert.deepEqual(imTraining(ohneKnopf, 'info').map((e) => e.textContent), ['Training nach Anleitung im Kurs.']);
  assert.equal(ausweichKnoepfe(ohneKnopf).length, 0);

  const dok = aufbauenAm(MI, mitPlan([{ ...kurs, ausweich }]));
  const [block] = imTraining(dok, 'einheit');
  assert.deepEqual(block.children.map((k) => k.className), ['training-titel', 'einheit-zeile', 'info', 'ausweich-knopf']);
  assert.equal(imTraining(dok, 'info')[0].textContent, 'Training nach Anleitung im Kurs.');
  assert.equal(imTraining(dok, 'hauptknopf').length, 0);
  assert.equal(ausweichKnoepfe(dok)[0].textContent, 'Kurs fällt aus? Ersatztraining zeigen', 'eine Einheit: ohne Titel');
  ausweichKnoepfe(dok)[0].click();
  assert.equal(imTraining(dok, 'hauptknopf').length, 1);
  assert.equal(imTraining(dok, 'info').length, 0);
  ausweichKnoepfe(dok)[0].click();
  assert.equal(imTraining(dok, 'hauptknopf').length, 0);
  // Testfall «ohne-schritte»: der Kurs am Mittwoch sagt «nach Anleitung», die Mobilität, was fehlt
  const ohne = aufbauen(testdatenErstellen(HEUTE, 'ohne-schritte'));
  tagIn(ohne, MI).click();
  assert.deepEqual(imTraining(ohne, 'info').map((e) => e.textContent),
    ['Training nach Anleitung im Kurs.', 'Für diese Einheit sind noch keine Schritte da. Frag Claude im Chat danach.']);
});

test('Ruhige Angaben mit mehreren Stücken: kein «·» als Text, Vorlesegeräte hören die Trennung', () => {
  const dok = aufbauen(mitPlan([{
    datum: HEUTE,
    titel: 'Erfunden',
    schritte: [{ text: 'Erfunden', gewicht: { kg: 9, stufe: 'Pro' }, puls: { von: 130, bis: 145 }, pause: { sek: 120 } }],
  }]));
  hauptknopf(dok).click();
  const [zeile] = imTraining(dok, 'ruhig');
  const stuecke = zeile.children.filter((k) => k.classList.contains('ruhig-stueck')).map((k) => lesbar(k.textContent));
  assert.deepEqual(stuecke, ['Pro', 'Puls 130–145 bpm', 'Pause 2 min']);
  assert.ok(stuecke.every((s) => !s.includes('·')), 'der Punkt kommt aus stil.css');
  assert.equal(lesbar(zeile.textContent), 'Pro · Puls 130–145 bpm · Pause 2 min');
  assert.equal(sichtbarTief(zeile), 'ProPuls 130–145 bpmPause 2 min');
  const css = readFileSync(new URL('../src/stil.css', import.meta.url), 'utf8');
  assert.match(css, /\.ruhig \{[^}]*overflow-x: clip/, 'Punkt am Zeilenanfang wird weggeschnitten');
  assert.match(css, /\.ruhig-stueck ~ \.ruhig-stueck::before \{[^}]*content: '·' \/ ''/);
});

test('Zeilen: Werte rechts für Vorlesegeräte versteckt, dafür hinter dem Namen (Spec 005, Abschnitt 1)', () => {
  const dok = aufbauen();
  tagIn(dok, '2026-12-29').click();
  hauptknopf(dok).click();
  const werte = imTraining(dok, 'zeile-werte');
  assert.equal(werte.length, 5);
  assert.ok(werte.every((e) => e.getAttribute('aria-hidden') === 'true'));
  // Wiederholungen: Zahl gross, «Wdh.» klein daneben
  const [menge] = imTraining(dok, 'zeile').filter((li) => zeileLesen(li).name === 'Klimmzüge')
    .map((li) => li.finden((k) => k.classList.contains('zeile-menge'))[0]);
  assert.equal(lesbar(menge.kinder[0].textContent), '4 × 5–6');
  assert.equal(menge.children[0].className, 'wert-einheit');
  assert.equal(menge.children[0].textContent, 'Wdh.');
});

test('Zeilen: Name, Werte, darunter km/h und ruhige Angaben, auch im Rahmen; vorgelesen bleibt alles gleich', () => {
  for (const [fall, tag] of [[undefined, '2026-12-28'], [undefined, '2026-12-29'], ['runde-mit-teilen', '2026-12-30']]) {
    const dok = aufbauen(testdatenErstellen(HEUTE, fall));
    tagIn(dok, tag).click();
    hauptknopf(dok).click();
    const zeilen = imTraining(dok, 'zeile');
    assert.ok(zeilen.length > 0, `${fall ?? 'standard'} ${tag}`);
    for (const li of zeilen) {
      const klassen = li.children.map((k) => k.className).filter((k) => k !== 'info');
      const unten = li.children.find((k) => k.className === 'zeile-unten');
      const erwartet = unten ? ['zeile-name', 'zeile-werte', 'zeile-unten'] : ['zeile-name', 'zeile-werte'];
      assert.deepEqual(klassen, erwartet, `${fall ?? 'standard'} ${tag}: ${zeileLesen(li).name}`);
      if (unten) assert.ok(unten.children.length > 0, 'kein leerer Block unter dem Namen');
    }
  }
  // Schwelle: Vorlesegeräte hören Name mit Menge, dann km/h, Pace und Puls
  const dok = aufbauen();
  tagIn(dok, '2026-12-28').click();
  hauptknopf(dok).click();
  const schwelle = imTraining(dok, 'zeile').find((li) => li.finden((k) => k.classList.contains('zeile-tempo')).length > 0);
  const vorgelesen = schwelle.children.filter((k) => k.getAttribute('aria-hidden') !== 'true').map((k) => lesbar(k.textContent));
  const z = zeileLesen(schwelle);
  assert.equal(vorgelesen[0], z.vorlesen, 'zuerst der Name mit Menge');
  assert.ok(vorgelesen[1].startsWith(z.tempo), 'danach km/h');
  assert.ok(z.ruhig.every((stueck) => vorgelesen[1].includes(stueck)), 'danach die ruhigen Angaben');
});

test('Gewichtsspalte: gleiche Breite für alle Zeilen einer Einheit, ohne Gewicht fällt sie weg (Kriterium 2)', () => {
  const dok = aufbauen(mitPlan([
    { datum: HEUTE, titel: 'Erfunden A', schritte: [{ text: 'A1', dauerMin: 5 }, { text: 'A2', gewicht: { kg: 102.5 } }] },
    { datum: HEUTE, titel: 'Erfunden B', schritte: [{ text: 'B1', dauerMin: 5 }] },
  ]));
  hauptknopf(dok).click();
  const [a, b] = imTraining(dok, 'schritte-liste');
  assert.equal(a.style.getPropertyValue('--gewicht-breite'), 'calc(66px + 0.6em)');
  assert.ok(!a.classList.contains('schritte-liste--ohne-gewicht'));
  assert.equal(b.style.getPropertyValue('--gewicht-breite'), '');
  assert.ok(b.classList.contains('schritte-liste--ohne-gewicht'));
});

test('Testfall «lange-namen»: lange Pause im Rahmen, langer Name mit «?» und «pro Hand», einzelnes geschätztes Tempo', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'lange-namen'));
  tagIn(dok, '2026-12-30').click();
  hauptknopf(dok).click();
  assert.equal(lesbar(imTraining(dok, 'rahmen-pause')[0].textContent), 'Pause 1:30 min, nach jeder Runde');
  const zeilen = imTraining(dok, 'zeile').map(zeileLesen);
  const lang = zeilen.filter((z) => z.name === 'Schulterdrücken mit Kurzhanteln');
  assert.deepEqual(lang.map((z) => [z.menge, z.gewicht, z.zusatz]), [
    ['3 × 8–10 Wdh.', '?', 'pro Hand'],
    ['8–10 Wdh.', '?', 'pro Hand'],
  ]);
  assert.equal(lang[0].vorlesen,
    'Schulterdrücken mit Kurzhanteln: 3 Runden mit 8 bis 10 Wiederholungen, Gewicht noch nicht bekannt, pro Hand');
  assert.ok(zeilen.some((z) => z.tempo === 'ca. 12,0 km/h (geschätzt)'));
  assert.equal(imTraining(dok, 'info').length, 1, 'Satz zum «?» einmal pro Einheit');
});

// Spec 006, Teil 6-4b1: Knopf «Feedback geben» und Formular, nur mit der Option «feedback».
/** Startseite mit Feedback wie lokal: speichern legt ab und meldet zurück. */
function mitFeedback(daten = testdatenErstellen(HEUTE)) {
  const dok = dokumentErstellen(kennungenAus(geruest));
  const gespeichert = [];
  let seite = null;
  const feedback = {
    jetzt: () => new Date('2026-12-31T17:00:00.000Z'),
    speichern: (schluessel, dokument) => {
      gespeichert.push({ schluessel, dokument });
      seite.gespeichertMelden({ schluessel, dokument });
    },
  };
  seite = startseiteAufbauen(dok, daten, HEUTE, { feedback });
  return { dok, gespeichert, seite };
}
const feedbackKnoepfe = (dok) => imTraining(dok, 'feedback-knopf');
const formulare = (dok) => imTraining(dok, 'formular');
const knopfMitText = (dok, text) => dok.getElementById('training').finden((e) => e.tagName === 'BUTTON' && e.textContent === text)[0];

test('Spec 006: ohne Option «feedback» gibt es keinen Knopf (so im Artefakt bis 6-4c)', () => {
  const dok = aufbauen();
  for (const iso of ['2026-12-28', '2026-12-31']) {
    tagIn(dok, iso).click();
    assert.equal(feedbackKnoepfe(dok).length, 0, iso);
    assert.doesNotMatch(dok.getElementById('training').textContent, /Feedback/, iso);
  }
});

test('Spec 006: Knopf heute und an vergangenen Tagen, nicht an kommenden und nicht am Ruhetag', () => {
  const { dok } = mitFeedback();
  assert.deepEqual(feedbackKnoepfe(dok).map((k) => k.textContent), ['Feedback geben']);
  for (const iso of ['2027-01-01', '2027-01-02', '2027-01-03']) {
    tagIn(dok, iso).click();
    assert.equal(feedbackKnoepfe(dok).length, 0, iso);
  }
  // Montag: erfundene Rückmeldung, «Erledigt» und ruhig die Anstrengung
  tagIn(dok, '2026-12-28').click();
  assert.deepEqual(feedbackKnoepfe(dok).map((k) => k.textContent), ['Feedback ändern']);
  assert.equal(imTraining(dok, 'etikett')[0].textContent, 'Erledigt');
  assert.equal(imTraining(dok, 'einheit-feedback')[0].textContent, 'Anstrengung 6 von 10');
  // Mittwoch, zwei Einheiten: Vorlesegeräte hören den Titel, der Knopf steht vor «Kurs fällt aus?»
  tagIn(dok, '2026-12-30').click();
  assert.deepEqual(feedbackKnoepfe(dok).map((k) => k.textContent), ['Feedback geben, HYROX-Kurs', 'Feedback geben, Mobilität']);
});

test('Spec 006: kein Knopf, wenn zwei Einheiten am Tag dieselbe id haben', () => {
  const einheit = (titel) => ({ id: 'erfunden-doppelt', datum: HEUTE, titel, schritte: [{ text: 'Erfunden', dauerMin: 5 }] });
  const { dok } = mitFeedback(mitPlan([einheit('Erfunden A'), einheit('Erfunden B'), { ...einheit('Erfunden C'), id: 'erfunden-einzeln' }]));
  assert.deepEqual(feedbackKnoepfe(dok).map((k) => k.textContent), ['Feedback geben, Erfunden C']);
});

test('Spec 006: öffnen, abbrechen und speichern, mit Fokus und «Erledigt · Anstrengung 7 von 10»', () => {
  const { dok, gespeichert } = mitFeedback();
  feedbackKnoepfe(dok)[0].click();
  assert.equal(formulare(dok).length, 1);
  // Das offene Formular ersetzt den Knopf (Spec 007, Abschnitt 1, Wunsch von Can)
  assert.equal(feedbackKnoepfe(dok).length, 0, 'kein Knopf neben dem offenen Formular');
  assert.equal(dok.activeElement, imTraining(dok, 'formular-titel')[0], 'Fokus auf «Wie war es?»');
  // Das Formular steht in der Einheit, vor «Training ansehen»
  const einheit = imTraining(dok, 'einheit')[0];
  assert.equal(einheit.finden((e) => e.classList.contains('formular')).length, 1);
  // Bei offenem Formular führt «Feedback speichern», «Training ansehen» tritt zurück
  assert.ok(knopfMitText(dok, 'Training ansehen').classList.contains('hauptknopf--zurueck'));

  knopfMitText(dok, 'Abbrechen').click();
  assert.equal(formulare(dok).length, 0);
  assert.deepEqual(feedbackKnoepfe(dok).map((k) => k.textContent), ['Feedback geben'], 'nach «Abbrechen» ist der Knopf wieder da');
  assert.equal(dok.activeElement, feedbackKnoepfe(dok)[0], 'und hat den Fokus');
  assert.ok(!knopfMitText(dok, 'Training ansehen').classList.contains('hauptknopf--zurueck'));

  feedbackKnoepfe(dok)[0].click();
  imTraining(dok, 'skala-wert')[6].click();
  knopfMitText(dok, 'Feedback speichern').click();
  assert.equal(gespeichert.length, 1);
  assert.equal(gespeichert[0].schluessel, 'rueckmeldung/2026-12-31_erfunden-locker');
  assert.equal(formulare(dok).length, 0);
  assert.equal(imTraining(dok, 'etikett')[0].textContent, 'Erledigt');
  assert.equal(imTraining(dok, 'einheit-feedback')[0].textContent, 'Anstrengung 7 von 10');
  assert.equal(feedbackKnoepfe(dok)[0].textContent, 'Feedback ändern');
  assert.equal(dok.activeElement, feedbackKnoepfe(dok)[0], 'Fokus auf «Feedback ändern»');
  // Ändern öffnet ausgefüllt
  feedbackKnoepfe(dok)[0].click();
  assert.equal(imTraining(dok, 'skala-wert')[6].getAttribute('aria-pressed'), 'true');
});

test('Spec 006: immer nur ein Formular; Tag wählen, «Kurs fällt aus?» und «Training schliessen» schliessen es', () => {
  const neu = () => mitFeedback(testdatenErstellen(HEUTE)).dok;
  // Zwei Einheiten am Tag (über den Donnerstag-Plan: Mittwoch ist vergangen)
  const zwei = neu();
  tagIn(zwei, '2026-12-30').click();
  feedbackKnoepfe(zwei)[0].click();
  // Beim Kurs steht das Formular, bei der Mobilität der Knopf
  assert.deepEqual(feedbackKnoepfe(zwei).map((k) => k.textContent), ['Feedback geben, Mobilität']);
  feedbackKnoepfe(zwei)[0].click();
  assert.equal(formulare(zwei).length, 1);
  assert.equal(imTraining(zwei, 'formular-einheit')[0].textContent, 'Mobilität');
  // Der Knopf beim Kurs ist wieder da, der bei der Mobilität ist ersetzt
  assert.deepEqual(feedbackKnoepfe(zwei).map((k) => k.textContent), ['Feedback geben, HYROX-Kurs']);
  assert.equal(zwei.activeElement, imTraining(zwei, 'formular-titel')[0]);
  tagIn(zwei, '2026-12-31').click();
  tagIn(zwei, '2026-12-30').click();
  assert.equal(formulare(zwei).length, 0, 'Tag wählen schliesst');

  // «Kurs fällt aus?» am Mittwoch (heute): schliesst, das Formular gilt dann fürs Ausweichtraining
  const mittwoch = dokumentErstellen(kennungenAus(geruest));
  startseiteAufbauen(mittwoch, testdatenErstellen('2026-12-30'), '2026-12-30', { feedback: { jetzt: () => new Date(), speichern: () => {} } });
  feedbackKnoepfe(mittwoch)[0].click();
  imTraining(mittwoch, 'ausweich-knopf')[0].click();
  assert.equal(formulare(mittwoch).length, 0);
  feedbackKnoepfe(mittwoch)[0].click();
  assert.equal(imTraining(mittwoch, 'formular-einheit')[0].textContent, 'Stationen ohne Kurs');

  // «Training schliessen»
  const offen = neu();
  hauptknopf(offen).click();
  feedbackKnoepfe(offen)[0].click();
  knopfMitText(offen, 'Training schliessen').click();
  assert.equal(formulare(offen).length, 0);
  assert.equal(imTraining(offen, 'schritte')[0].hidden, true);
  assert.equal(offen.activeElement, knopfMitText(offen, 'Training ansehen'));
});

test('Spec 006: planSetzen im Hintergrund und rueckmeldungenSetzen lassen ein offenes Formular stehen, mit Eingaben und Fokus', () => {
  const daten = testdatenErstellen(HEUTE);
  const { dok, seite } = mitFeedback(daten);
  feedbackKnoepfe(dok)[0].click();
  imTraining(dok, 'skala-wert')[6].click();
  const notiz = imTraining(dok, 'notiz')[0];
  notiz.value = 'Erfundene Notiz';
  notiz.ausloesen('input');
  notiz.focus();
  seite.planSetzen({ zustand: 'da', daten: daten.plan, hintergrund: true });
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: daten.rueckmeldungen });
  assert.equal(formulare(dok).length, 1);
  assert.equal(imTraining(dok, 'notiz')[0].value, 'Erfundene Notiz');
  assert.equal(imTraining(dok, 'skala-wert')[6].getAttribute('aria-pressed'), 'true');
  assert.equal(dok.activeElement, imTraining(dok, 'notiz')[0], 'Fokus bleibt in der Notiz');
});

// Spec 006, Teil 6-5a: Ein offenes Formular geht nie verloren. Stilles Neuladen und neuer Tag
// werden erst gebaut, wenn es gespeichert oder geschlossen ist. Alle Pläne sind erfunden.
const erfundeneEinheit = (datum, titel, id = 'erfunden-zurueck') => ({ id, datum, titel, schritte: [{ text: 'Erfunden locker', dauerMin: 30 }] });
const erfundenerPlan = (...einheiten) => ({ schema: 1, einheiten });
const titelIm = (dok) => imTraining(dok, 'training-titel').map((e) => e.textContent);
const gewaehlterTagIn = (dok) => dok.getElementById('woche').children.find((t) => t.getAttribute('aria-pressed') === 'true')?.getAttribute('data-datum');
const ersteZeile = (dok) => dok.getElementById('training').children[0];
const neuerStand = (...einheiten) => ({ zustand: 'da', daten: erfundenerPlan(...einheiten), hintergrund: true });

/** Erstes Formular öffnen, Anstrengung 7 und eine erfundene Notiz eintragen. */
function formularAusfuellen(dok) {
  feedbackKnoepfe(dok)[0].click();
  imTraining(dok, 'skala-wert')[6].click();
  const notiz = imTraining(dok, 'notiz')[0];
  notiz.value = 'Erfundene Notiz';
  notiz.ausloesen('input');
  return notiz;
}

/**
 * «Abbrechen» mit Eingaben (6-5b): Zuerst steht «Eingaben verwerfen?», das Formular und die
 * alte Ansicht bleiben, ein wartender Neubau wartet weiter. Dann «Verwerfen».
 */
function abbrechenUndVerwerfen(dok) {
  const vorher = titelIm(dok);
  knopfMitText(dok, 'Abbrechen').click();
  const frage = imTraining(dok, 'nachfrage')[0];
  assert.equal(frage?.hidden, false, 'die Frage steht');
  assert.equal(formulare(dok).length, 1, 'das Formular bleibt offen');
  assert.deepEqual(titelIm(dok), vorher, 'der wartende Neubau kommt noch nicht');
  knopfMitText(dok, 'Verwerfen').click();
}

/**
 * Nach einem Auslöser mit Eingaben (6-5b2: anderer Tag, «Training schliessen», «Kurs fällt aus?»,
 * anderes Formular): Die Frage steht, das Formular bleibt offen. Dann «Verwerfen».
 */
function frageUndVerwerfen(dok) {
  assert.equal(imTraining(dok, 'nachfrage')[0]?.hidden, false, 'die Frage steht');
  assert.equal(formulare(dok).length, 1, 'das Formular bleibt offen');
  knopfMitText(dok, 'Verwerfen').click();
}

test('Spec 006, 6-5a: stilles Neuladen lässt Formular, Eingaben, Fokus und alten Plan stehen; nach «Abbrechen» der neueste', () => {
  const { dok, seite } = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  hauptknopf(dok).click(); // Schritte offen
  const notiz = formularAusfuellen(dok);
  notiz.focus();
  const tageszeile = dok.getElementById('tageszeile').textContent;
  seite.planSetzen(neuerStand(erfundeneEinheit(HEUTE, 'Erfunden Neu A')));
  seite.planSetzen(neuerStand(erfundeneEinheit(HEUTE, 'Erfunden Neu B')));
  assert.deepEqual(titelIm(dok), ['Erfunden Alt'], 'der alte Plan bleibt');
  assert.equal(dok.getElementById('tageszeile').textContent, tageszeile);
  assert.equal(formulare(dok).length, 1);
  assert.equal(imTraining(dok, 'notiz')[0], notiz, 'dasselbe Formular');
  assert.equal(notiz.value, 'Erfundene Notiz');
  assert.equal(dok.activeElement, notiz, 'Fokus bleibt in der Notiz');

  abbrechenUndVerwerfen(dok); // 6-5b: mit Eingaben fragt «Abbrechen» zuerst
  assert.deepEqual(titelIm(dok), ['Erfunden Neu B'], 'nur der neueste Stand zählt');
  assert.equal(schritteBereich(dok).hidden, false, 'nach stillem Neuladen bleiben die Schritte offen');
  assert.equal(dok.activeElement, feedbackKnoepfe(dok)[0], 'Fokus auf «Feedback geben»');
});

test('Spec 006, 6-5a: zwei Wartezeiten; ein normaler Stand schliesst die Schritte, die nächste stille Wartezeit nicht', () => {
  const { dok, seite } = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  hauptknopf(dok).click();
  formularAusfuellen(dok);
  seite.planSetzen({ zustand: 'da', daten: erfundenerPlan(erfundeneEinheit(HEUTE, 'Erfunden Neu A')) });
  abbrechenUndVerwerfen(dok); // 6-5b: mit Eingaben fragt «Abbrechen» zuerst
  assert.deepEqual(titelIm(dok), ['Erfunden Neu A']);
  assert.equal(schritteBereich(dok).hidden, true, 'nach einem normalen Stand gehen die Schritte zu');

  hauptknopf(dok).click();
  formularAusfuellen(dok);
  seite.planSetzen(neuerStand(erfundeneEinheit(HEUTE, 'Erfunden Neu B')));
  abbrechenUndVerwerfen(dok); // 6-5b: mit Eingaben fragt «Abbrechen» zuerst
  assert.deepEqual(titelIm(dok), ['Erfunden Neu B']);
  assert.equal(schritteBereich(dok).hidden, false, 'die zweite Wartezeit beginnt wieder mit «offen»');
  // Danach wartet nichts mehr: Öffnen und Abbrechen baut denselben Stand
  formularAusfuellen(dok);
  abbrechenUndVerwerfen(dok); // 6-5b: mit Eingaben fragt «Abbrechen» zuerst
  assert.deepEqual(titelIm(dok), ['Erfunden Neu B']);
});

test('Spec 006, 6-5a: neuer Tag in derselben Woche wechselt erst nach dem Speichern, der gewählte Tag bleibt', () => {
  const plan = mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Donnerstag'), erfundeneEinheit('2027-01-01', 'Erfunden Freitag')]);
  const { dok, seite, gespeichert } = mitFeedback(plan);
  formularAusfuellen(dok);
  const datum = dok.getElementById('datum').textContent;
  const woche = wocheZustand(dok);
  seite.heuteSetzen('2027-01-01');
  assert.equal(dok.getElementById('datum').textContent, datum, 'Datum bleibt, solange das Formular offen ist');
  assert.equal(wocheZustand(dok), woche, 'Woche bleibt');
  assert.equal(formulare(dok).length, 1);

  knopfMitText(dok, 'Feedback speichern').click();
  assert.equal(gespeichert.length, 1);
  assert.equal(dok.getElementById('datum').textContent, datumLang('2027-01-01'), 'jetzt das neue Datum');
  assert.equal(gewaehlterTagIn(dok), HEUTE, 'der gewählte Tag bleibt in derselben Woche');
  assert.deepEqual(titelIm(dok), ['Erfunden Donnerstag']);
  assert.equal(feedbackKnoepfe(dok)[0].textContent, 'Feedback ändern');
  assert.equal(dok.activeElement, feedbackKnoepfe(dok)[0], 'Fokus auf «Feedback ändern»');
});

test('Spec 006, 6-5a: neue Woche bei offenem Formular; die Antwort des Laders geht nicht verloren, auch nach zwei neuen Tagen', () => {
  const { dok, seite } = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  formularAusfuellen(dok);
  seite.heuteSetzen('2027-01-04');
  seite.planSetzen({ zustand: 'laden' });
  seite.planSetzen({ zustand: 'da', daten: erfundenerPlan(erfundeneEinheit('2027-01-05', 'Erfunden Dienstag')) });
  seite.heuteSetzen('2027-01-05'); // gleiche Woche wie der gemerkte Tag: der geladene Plan bleibt
  assert.deepEqual(titelIm(dok), ['Erfunden Alt'], 'bis zum Schliessen die alte Ansicht');

  abbrechenUndVerwerfen(dok); // 6-5b: mit Eingaben fragt «Abbrechen» zuerst
  assert.deepEqual(titelIm(dok), ['Erfunden Dienstag'], 'der neue Plan, nicht «Plan wird geladen»');
  assert.equal(dok.getElementById('woche').children[0].getAttribute('data-datum'), '2027-01-04');
  assert.equal(gewaehlterTagIn(dok), '2027-01-05', 'in der neuen Woche gilt der neue Tag');
  assert.equal(dok.getElementById('datum').textContent, datumLang('2027-01-05'));
  assert.equal(dok.activeElement, ersteZeile(dok), 'den alten Knopf gibt es nicht mehr: erste Zeile');
});

test('Spec 006, 6-5a: ein gemerkter Ladefehler zeigt nach dem Schliessen «Plan nicht geladen» mit «Nochmals versuchen»', () => {
  const { dok, seite } = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  formularAusfuellen(dok);
  seite.heuteSetzen('2027-01-04');
  seite.planSetzen({ zustand: 'fehler' });
  assert.deepEqual(titelIm(dok), ['Erfunden Alt']);
  abbrechenUndVerwerfen(dok); // 6-5b: mit Eingaben fragt «Abbrechen» zuerst
  assert.deepEqual(titelIm(dok), [FEHLER_TITEL]);
  assert.ok(dok.getElementById('training').finden((e) => e.getAttribute('data-fokus') === 'nochmals')[0], '«Nochmals versuchen»');
});

test('Spec 006, 6-5a: wirft der nachgeholte Bau, steht «Plan fehlerhaft», ohne Inhalt in der Konsole; der Speicherer läuft weiter', async (t) => {
  const meldungen = t.mock.method(console, 'error', () => {});
  const werfend = { schema: 1, get einheiten() { throw new Error('erfundener Inhalt'); } };
  for (const beide of [false, true]) {
    const dok = dokumentErstellen(kennungenAus(geruest));
    const geschrieben = [];
    let seite = null;
    const speicherer = rueckmeldungSpeichererErstellen({
      schreiben: async (schluessel) => { geschrieben.push(schluessel); },
      melden: (meldung) => seite.speicherMelden(meldung),
      zeitgeber: { setTimeout: () => 0, clearTimeout: () => {} },
    });
    const feedback = { jetzt: () => new Date('2026-12-31T17:00:00.000Z'), speichern: speicherer.speichern };
    seite = startseiteAufbauen(dok, mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]), HEUTE, { feedback });
    formularAusfuellen(dok);
    seite.planSetzen({ zustand: 'da', daten: werfend, hintergrund: true });
    // «beide»: auch der Ersatzbau wirft (die Woche lässt sich nicht bauen)
    if (beide) dok.getElementById('woche').replaceChildren = () => { throw new Error('erfundener Inhalt'); };
    knopfMitText(dok, 'Feedback speichern').click();
    await new Promise((fertig) => { setImmediate(fertig); });
    if (!beide) assert.deepEqual(titelIm(dok), [UNLESBAR_TITEL]);
    speicherer.speichern('rueckmeldung/2026-12-30_erfunden-zweit', { erfunden: true });
    await new Promise((fertig) => { setImmediate(fertig); });
    assert.deepEqual(geschrieben, ['rueckmeldung/2026-12-31_erfunden-zurueck', 'rueckmeldung/2026-12-30_erfunden-zweit'],
      `zweites Speichern geht noch hinaus (beide: ${beide})`);
  }
  assert.ok(meldungen.mock.calls.length >= 3);
  for (const aufruf of meldungen.mock.calls) {
    assert.deepEqual(aufruf.arguments, ['CanDo: Plan lässt sich nicht anzeigen'], 'nur der feste Satz, nie Inhalte');
  }
});

test('Spec 006, 6-5a: «Training schliessen» und Tag wählen holen den wartenden Stand nach, mit Fokus', () => {
  // Training schliessen
  const zu = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  hauptknopf(zu.dok).click();
  formularAusfuellen(zu.dok);
  zu.seite.planSetzen(neuerStand(erfundeneEinheit(HEUTE, 'Erfunden Neu')));
  knopfMitText(zu.dok, 'Training schliessen').click();
  frageUndVerwerfen(zu.dok); // 6-5b2: mit Eingaben zuerst die Frage
  assert.deepEqual(titelIm(zu.dok), ['Erfunden Neu']);
  assert.equal(formulare(zu.dok).length, 0);
  assert.equal(schritteBereich(zu.dok).hidden, true);
  assert.equal(zu.dok.activeElement, knopfMitText(zu.dok, 'Training ansehen'));

  // Tag wählen, gleiche Woche: der neue Knopf des Tags bekommt den Fokus
  const tag = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  formularAusfuellen(tag.dok);
  tag.seite.planSetzen(neuerStand(erfundeneEinheit(HEUTE, 'Erfunden Neu'), erfundeneEinheit('2026-12-30', 'Erfunden Mittwoch neu', 'erfunden-mi')));
  const mittwoch = tagIn(tag.dok, '2026-12-30');
  mittwoch.focus();
  mittwoch.click();
  frageUndVerwerfen(tag.dok);
  assert.deepEqual(titelIm(tag.dok), ['Erfunden Mittwoch neu']);
  assert.equal(gewaehlterTagIn(tag.dok), '2026-12-30');
  assert.notEqual(tagIn(tag.dok, '2026-12-30'), mittwoch, 'die Woche ist neu gebaut');
  assert.equal(tag.dok.activeElement, tagIn(tag.dok, '2026-12-30'));

  // Tag wählen, wartende neue Woche: es gilt der neue Tag, Fokus auf die erste Zeile
  const neu = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  formularAusfuellen(neu.dok);
  neu.seite.heuteSetzen('2027-01-04');
  neu.seite.planSetzen({ zustand: 'da', daten: erfundenerPlan(erfundeneEinheit('2027-01-04', 'Erfunden Montag')) });
  const alterTag = tagIn(neu.dok, '2026-12-30');
  alterTag.focus();
  alterTag.click();
  frageUndVerwerfen(neu.dok);
  assert.equal(gewaehlterTagIn(neu.dok), '2027-01-04');
  assert.deepEqual(titelIm(neu.dok), ['Erfunden Montag']);
  assert.equal(neu.dok.activeElement, ersteZeile(neu.dok));
});

test('Spec 006, 6-5a: «Kurs fällt aus?» holt den wartenden Stand nach und schaltet um', () => {
  const MI_HEUTE = '2026-12-30';
  const dok = dokumentErstellen(kennungenAus(geruest));
  const daten = testdatenErstellen(MI_HEUTE);
  const seite = startseiteAufbauen(dok, daten, MI_HEUTE, { feedback: { jetzt: () => new Date(), speichern: () => {} } });
  formularAusfuellen(dok);
  const neuerPlan = JSON.parse(JSON.stringify(daten.plan));
  const kurs = neuerPlan.einheiten.find((e) => e.ausweich && e.datum === MI_HEUTE);
  kurs.ausweich.titel = 'Erfundenes Ausweichtraining neu';
  seite.planSetzen({ zustand: 'da', daten: neuerPlan, hintergrund: true });
  ausweichKnoepfe(dok)[0].click();
  frageUndVerwerfen(dok); // 6-5b2: mit Eingaben zuerst die Frage
  assert.equal(formulare(dok).length, 0);
  assert.ok(titelIm(dok).includes('Erfundenes Ausweichtraining neu'), 'der neue Stand, schon umgeschaltet');
  assert.equal(dok.activeElement, ausweichKnoepfe(dok)[0], 'Fokus auf «Zurück zum Kurs»');
});

test('Spec 006, 6-5a: ein anderes Formular bei wartendem Stand öffnet mit den neuen Daten; fehlt oder gesperrt: Fokus', () => {
  const a = erfundeneEinheit(HEUTE, 'Erfunden A', 'erfunden-a');
  const b = erfundeneEinheit(HEUTE, 'Erfunden B', 'erfunden-b');
  // Die Einheit gibt es noch, mit neuem Titel
  const da = mitFeedback(mitPlan([a, b]));
  formularAusfuellen(da.dok);
  da.seite.planSetzen(neuerStand(a, { ...b, titel: 'Erfunden B neu' }));
  feedbackKnoepfe(da.dok)[0].click(); // der Knopf von B aus der alten Ansicht
  frageUndVerwerfen(da.dok); // 6-5b2: mit Eingaben in A zuerst die Frage
  assert.equal(formulare(da.dok).length, 1);
  assert.equal(imTraining(da.dok, 'formular-einheit')[0].textContent, 'Erfunden B neu');
  assert.equal(da.dok.activeElement, imTraining(da.dok, 'formular-titel')[0]);

  // Die Einheit fehlt im neuen Stand
  const weg = mitFeedback(mitPlan([a, b]));
  formularAusfuellen(weg.dok);
  weg.seite.planSetzen(neuerStand(a));
  feedbackKnoepfe(weg.dok)[0].click();
  frageUndVerwerfen(weg.dok);
  assert.equal(formulare(weg.dok).length, 0);
  assert.equal(weg.dok.activeElement, ersteZeile(weg.dok));

  // Der Knopf ist inzwischen gesperrt (die Rückmeldungen laden): kein Formular, Fokus darauf
  const gesperrt = mitFeedback(mitPlan([a, b]));
  formularAusfuellen(gesperrt.dok);
  const alterKnopf = feedbackKnoepfe(gesperrt.dok)[0];
  gesperrt.seite.planSetzen(neuerStand(a, b));
  gesperrt.seite.rueckmeldungenSetzen({ zustand: 'laden' });
  alterKnopf.click();
  frageUndVerwerfen(gesperrt.dok);
  assert.equal(formulare(gesperrt.dok).length, 0);
  const knopfB = feedbackKnoepfe(gesperrt.dok).find((k) => k.getAttribute('data-fokus') === 'feedback:rueckmeldung/2026-12-31_erfunden-b');
  assert.equal(knopfB.getAttribute('aria-disabled'), 'true');
  assert.equal(gesperrt.dok.activeElement, knopfB);
});

test('Spec 006, 6-5a: rueckmeldungenSetzen bei wartendem Stand lässt alte Ansicht und Formular stehen', () => {
  const daten = mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]);
  const { dok, seite } = mitFeedback(daten);
  const notiz = formularAusfuellen(dok);
  seite.planSetzen(neuerStand(erfundeneEinheit(HEUTE, 'Erfunden Neu')));
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: [] });
  assert.deepEqual(titelIm(dok), ['Erfunden Alt']);
  assert.equal(imTraining(dok, 'notiz')[0], notiz);
  assert.equal(notiz.value, 'Erfundene Notiz');
});

test('Spec 006, 6-5a: späte Meldung «gespeichert» nach «Abbrechen» und Neubau zeigt «Feedback ändern»', () => {
  const dok = dokumentErstellen(kennungenAus(geruest));
  const gesendet = [];
  const feedback = { jetzt: () => new Date('2026-12-31T17:00:00.000Z'), speichern: (schluessel, dokument) => gesendet.push({ schluessel, dokument }) };
  const seite = startseiteAufbauen(dok, mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]), HEUTE, { feedback });
  formularAusfuellen(dok);
  knopfMitText(dok, 'Feedback speichern').click();
  seite.planSetzen(neuerStand(erfundeneEinheit(HEUTE, 'Erfunden Neu')));
  abbrechenUndVerwerfen(dok); // 6-5b: mit Eingaben fragt «Abbrechen» zuerst
  assert.deepEqual(titelIm(dok), ['Erfunden Neu']);
  assert.equal(feedbackKnoepfe(dok)[0].textContent, 'Feedback geben');
  seite.speicherMelden({ zustand: 'gespeichert', ...gesendet[0] });
  assert.equal(feedbackKnoepfe(dok)[0].textContent, 'Feedback ändern');
  assert.deepEqual(titelIm(dok), ['Erfunden Neu']);
});

// Spec 006, Teil 6-5b2: die übrigen Auslöser der Nachfrage, der neueste Wunsch und der Tag in einer
// neuen Woche. Alle Daten sind erfunden.
const frage = (dok) => imTraining(dok, 'nachfrage')[0];
const frageSteht = (dok) => frage(dok)?.hidden === false;

/** Die Frage steht, das Formular ist offen, der Fokus liegt auf der Frage, gescrollt wird mittig. */
function frageGestellt(dok, wofuer) {
  assert.ok(frageSteht(dok), `${wofuer}: die Frage steht`);
  assert.equal(formulare(dok).length, 1, `${wofuer}: das Formular bleibt offen`);
  assert.equal(dok.activeElement, frage(dok), `${wofuer}: Fokus auf der Frage`);
  assert.deepEqual(frage(dok).gescrollt.at(-1), { block: 'center', behavior: 'auto' }, `${wofuer}: mittig, ohne Animation`);
}

test('6-5b2: anderer Tag mit Eingaben fragt; der Tag bleibt gewählt; «Weiter ausfüllen», dann «Verwerfen» wechselt mit Fokus auf den Tag', () => {
  const { dok, gespeichert } = mitFeedback();
  const notiz = formularAusfuellen(dok);
  tagIn(dok, '2026-12-30').click();
  frageGestellt(dok, 'anderer Tag');
  assert.equal(gewaehlterTagIn(dok), HEUTE, 'Donnerstag bleibt gewählt');
  assert.equal(tagIn(dok, '2026-12-30').getAttribute('aria-pressed'), 'false');

  knopfMitText(dok, 'Weiter ausfüllen').click();
  assert.equal(frageSteht(dok), false);
  assert.equal(gewaehlterTagIn(dok), HEUTE, 'nach «Weiter ausfüllen» passiert nichts');
  assert.equal(imTraining(dok, 'notiz')[0], notiz);
  assert.equal(dok.activeElement, knopfMitText(dok, 'Feedback speichern'));

  tagIn(dok, '2026-12-30').click();
  frageGestellt(dok, 'nochmals');
  knopfMitText(dok, 'Verwerfen').click();
  assert.equal(gewaehlterTagIn(dok), '2026-12-30');
  assert.equal(formulare(dok).length, 0);
  assert.equal(dok.activeElement, tagIn(dok, '2026-12-30'), 'Fokus auf dem Mittwoch');
  assert.equal(gespeichert.length, 0, 'nichts geschrieben');
});

test('6-5b2: ohne Eingaben schliesst ein anderer Tag sofort; der schon gewählte Tag ändert nichts', () => {
  const ohne = mitFeedback().dok;
  feedbackKnoepfe(ohne)[0].click();
  tagIn(ohne, '2026-12-30').click();
  assert.equal(formulare(ohne).length, 0);
  assert.equal(gewaehlterTagIn(ohne), '2026-12-30');

  const gleich = mitFeedback().dok;
  const notiz = formularAusfuellen(gleich);
  tagIn(gleich, HEUTE).click();
  assert.equal(frageSteht(gleich), false, 'keine Frage');
  assert.equal(imTraining(gleich, 'notiz')[0], notiz, 'das Formular bleibt, mit Eingaben');
  assert.equal(notiz.value, 'Erfundene Notiz');
});

test('6-5b2: «Training schliessen» mit Eingaben fragt; die Schritte bleiben offen bis «Verwerfen»', () => {
  const { dok } = mitFeedback();
  hauptknopf(dok).click();
  formularAusfuellen(dok);
  knopfMitText(dok, 'Training schliessen').click();
  frageGestellt(dok, 'Training schliessen');
  assert.equal(schritteBereich(dok).hidden, false, 'Schritte bleiben offen');
  assert.ok(knopfMitText(dok, 'Training schliessen'));
  knopfMitText(dok, 'Verwerfen').click();
  assert.equal(formulare(dok).length, 0);
  assert.equal(schritteBereich(dok).hidden, true);
  assert.equal(dok.activeElement, knopfMitText(dok, 'Training ansehen'));
});

test('6-5b2: «Kurs fällt aus?» mit Eingaben fragt; die Wahl ändert sich erst nach «Verwerfen»', () => {
  const MI_HEUTE = '2026-12-30';
  const dok = dokumentErstellen(kennungenAus(geruest));
  startseiteAufbauen(dok, testdatenErstellen(MI_HEUTE), MI_HEUTE, { feedback: { jetzt: () => new Date(), speichern: () => {} } });
  formularAusfuellen(dok);
  ausweichKnoepfe(dok)[0].click();
  frageGestellt(dok, 'Kurs fällt aus?');
  assert.ok(sichtbar(ausweichKnoepfe(dok)[0]).startsWith('Kurs fällt aus?'), 'noch der Kurs');
  assert.equal(imTraining(dok, 'formular-einheit')[0].textContent, 'HYROX-Kurs');
  knopfMitText(dok, 'Verwerfen').click();
  assert.equal(formulare(dok).length, 0);
  assert.ok(sichtbar(ausweichKnoepfe(dok)[0]).startsWith('Zurück zum Kurs'));
  assert.equal(dok.activeElement, ausweichKnoepfe(dok)[0], 'Fokus auf «Zurück zum Kurs»');
});

test('6-5b2: ein anderes Formular mit Eingaben fragt im offenen; nach «Verwerfen» ist das andere offen', () => {
  const { dok } = mitFeedback();
  tagIn(dok, '2026-12-30').click();
  formularAusfuellen(dok); // HYROX-Kurs
  feedbackKnoepfe(dok)[0].click(); // Mobilität
  frageGestellt(dok, 'anderes Formular');
  assert.equal(imTraining(dok, 'formular-einheit')[0].textContent, 'HYROX-Kurs');
  knopfMitText(dok, 'Verwerfen').click();
  assert.equal(formulare(dok).length, 1);
  assert.equal(imTraining(dok, 'formular-einheit')[0].textContent, 'Mobilität');
  assert.equal(imTraining(dok, 'notiz')[0].value, '', 'das neue Formular ist leer');
  assert.equal(dok.activeElement, imTraining(dok, 'formular-titel')[0]);
});

test('6-5b2: der neueste Wunsch gilt; Fokus wieder auf der Frage', () => {
  const { dok } = mitFeedback();
  hauptknopf(dok).click();
  formularAusfuellen(dok);
  tagIn(dok, '2026-12-30').click();
  frageGestellt(dok, 'zuerst der Tag');
  imTraining(dok, 'notiz')[0].focus();
  knopfMitText(dok, 'Training schliessen').click();
  frageGestellt(dok, 'dann Training schliessen');
  knopfMitText(dok, 'Verwerfen').click();
  assert.equal(gewaehlterTagIn(dok), HEUTE, 'der Tag-Wunsch ist ersetzt');
  assert.equal(schritteBereich(dok).hidden, true);
  assert.equal(dok.activeElement, knopfMitText(dok, 'Training ansehen'));
});

test('6-5b2: kommt «gespeichert» mit denselben Eingaben, während die Frage steht, gilt der neueste Wunsch', () => {
  const dok = dokumentErstellen(kennungenAus(geruest));
  const gesendet = [];
  const feedback = { jetzt: () => new Date('2026-12-31T17:00:00.000Z'), speichern: (schluessel, dokument) => gesendet.push({ schluessel, dokument }) };
  const seite = startseiteAufbauen(dok, testdatenErstellen(HEUTE), HEUTE, { feedback });
  formularAusfuellen(dok);
  knopfMitText(dok, 'Feedback speichern').click();
  tagIn(dok, '2026-12-29').click();
  tagIn(dok, '2026-12-30').click();
  frageGestellt(dok, 'zwei Tage nacheinander');
  seite.speicherMelden({ zustand: 'gespeichert', ...gesendet[0] });
  assert.equal(formulare(dok).length, 0);
  assert.equal(gewaehlterTagIn(dok), '2026-12-30', 'der zuletzt gewählte Tag');
  assert.equal(dok.activeElement, tagIn(dok, '2026-12-30'));
  tagIn(dok, HEUTE).click();
  assert.equal(feedbackKnoepfe(dok)[0].textContent, 'Feedback ändern', 'gespeichert');
});

test('6-5b2: Tag gewählt, die Frage steht, inzwischen neue Woche; nach «Verwerfen» gilt der Tag oder heute', () => {
  // Gleiche Woche: der gewählte Mittwoch gilt, «heute» ist der neue Tag
  const gleich = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt'), erfundeneEinheit('2026-12-30', 'Erfunden Mittwoch', 'erfunden-mi')]));
  formularAusfuellen(gleich.dok);
  tagIn(gleich.dok, '2026-12-30').click();
  gleich.seite.heuteSetzen('2027-01-01');
  assert.equal(gleich.dok.getElementById('datum').textContent, datumLang(HEUTE), 'der neue Tag wartet');
  knopfMitText(gleich.dok, 'Verwerfen').click();
  assert.equal(gewaehlterTagIn(gleich.dok), '2026-12-30');
  assert.equal(gleich.dok.getElementById('datum').textContent, datumLang('2027-01-01'));
  assert.equal(gleich.dok.activeElement, tagIn(gleich.dok, '2026-12-30'));

  // Neue Woche, der Plan ist schon da: den Mittwoch gibt es nicht, es gilt heute, Fokus auf die erste Zeile
  const neu = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  formularAusfuellen(neu.dok);
  tagIn(neu.dok, '2026-12-30').click();
  neu.seite.heuteSetzen('2027-01-04');
  neu.seite.planSetzen({ zustand: 'da', daten: erfundenerPlan(erfundeneEinheit('2027-01-04', 'Erfunden Montag')) });
  assert.ok(frageSteht(neu.dok), 'die Frage steht weiter');
  knopfMitText(neu.dok, 'Verwerfen').click();
  assert.equal(gewaehlterTagIn(neu.dok), '2027-01-04');
  assert.deepEqual(titelIm(neu.dok), ['Erfunden Montag']);
  assert.equal(neu.dok.activeElement, ersteZeile(neu.dok));

  // Neue Woche, der Plan lädt noch: der Fokus wartet auf die Antwort
  const laden = mitFeedback(mitPlan([erfundeneEinheit(HEUTE, 'Erfunden Alt')]));
  formularAusfuellen(laden.dok);
  tagIn(laden.dok, '2026-12-30').click();
  laden.seite.heuteSetzen('2027-01-04');
  knopfMitText(laden.dok, 'Verwerfen').click();
  assert.equal(gewaehlterTagIn(laden.dok), '2027-01-04');
  laden.seite.planSetzen({ zustand: 'da', daten: erfundenerPlan(erfundeneEinheit('2027-01-04', 'Erfunden Montag')) });
  assert.deepEqual(titelIm(laden.dok), ['Erfunden Montag']);
  assert.equal(laden.dok.activeElement, ersteZeile(laden.dok));
});

// Spec 006, Teil 6-6: Gewichtsvorschlag mit Grund im Training und Hinweis nach Schmerzen.
// Alle Daten sind erfunden.
const grundIn = (li) => li.finden((e) => e.classList.contains('zeile-grund')).map((e) => lesbar(e.textContent));
const zusaetzeIn = (li) => li.finden((e) => e.classList.contains('gewicht-zusatz')).map((e) => lesbar(e.textContent));
const schmerzHinweis = (dok) => imTraining(dok, 'schmerz-hinweis').map((e) => lesbar(e.textContent));
const HINWEIS_REST = 'Schmerzen oder krank gemeldet. Mach nichts Hartes, bis es vorbei ist. Wird es nicht besser, lass es abklären.';

/** Dienstag der Fälle «kraft-…» aufklappen; gibt die Zeilen ausserhalb von Rahmen zurück. */
function kraftAufklappen(dok) {
  tagIn(dok, '2026-12-29').click();
  hauptknopf(dok).click();
  return imTraining(dok, 'schritte-liste')[0].children.filter((k) => k.classList.contains('zeile'));
}

test('6-6: Vorschlag mit Grund statt «?», «Letztes Mal …» beim Plan-Gewicht; der Satz zum «?» bleibt für das übrige «?»', () => {
  const { dok } = mitFeedback(testdatenErstellen(HEUTE, 'kraft-vorschlag'));
  const zeilen = kraftAufklappen(dok);
  const [, kreuz, bank, rudern, einarmig, carry] = zeilen;
  assert.equal(zeileLesen(kreuz).gewicht, '102,5 kg');
  assert.deepEqual(grundIn(kreuz), ['Letztes Mal 100 kg.']);
  assert.equal(zeileLesen(bank).gewicht, '52,5 kg');
  assert.deepEqual(zusaetzeIn(bank), ['Vorschlag']);
  assert.deepEqual(grundIn(bank), ['Letztes Mal 50 kg, alle Sätze 8. Darum 2,5 kg mehr.']);
  assert.equal(zeileLesen(bank).vorlesen, 'Bankdrücken: 4 Runden mit 6 bis 8 Wiederholungen, 52,5 kg, Vorschlag');
  // Der Grund steht vor den übrigen ruhigen Angaben
  const unten = bank.finden((e) => e.classList.contains('zeile-unten'))[0];
  assert.ok(unten.children[0].classList.contains('zeile-grund'));
  assert.deepEqual(grundIn(rudern), ['Letztes Mal 40 kg, 8 bis 9 Wiederholungen. Darum gleich viel.']);
  assert.equal(zeileLesen(einarmig).gewicht, '?');
  assert.deepEqual(zusaetzeIn(carry), ['pro Hand', 'Vorschlag'], 'untereinander, ohne «·»');
  assert.equal(zeileLesen(carry).vorlesen, 'Farmer’s Carry: 4 Runden mit 40 m, 24 kg pro Hand, Vorschlag');
  // Satz zum «?» genau einmal, bei «Einarmiges Rudern»
  assert.deepEqual(imTraining(dok, 'info').map((e) => e.textContent), [fragezeichenSatz()]);
  assert.ok(einarmig.children.some((k) => k.classList.contains('info')));
  // Rahmen mit eigener Übung: «20 kg · Vorschlag» im Unterkopf, Grund als eigene Zeile
  const rahmen = imTraining(dok, 'rahmen')[0];
  assert.deepEqual(stueckeIn(rahmen.finden((e) => e.classList.contains('rahmen-unterkopf'))[0]), ['Erfundene Kombi mit Kurzhantel', '20 kg', 'Vorschlag']);
  assert.deepEqual(rahmen.finden((e) => e.classList.contains('rahmen-grund')).map((e) => lesbar(e.textContent)), ['Letztes Mal 20 kg.']);
  // Die Gewichtsspalte reicht für «102,5»
  assert.equal(imTraining(dok, 'schritte-liste')[0].style.getPropertyValue('--gewicht-breite'), 'calc(66px + 0.6em)');
  assert.equal(schmerzHinweis(dok).length, 0, 'kein Hinweis ohne Schmerzen');
});

test('6-6: Rückmeldungen laden → «?» ohne Satz; Ladefehler → «?» und «Deine letzten Gewichte …» in Bernstein', () => {
  const daten = testdatenErstellen(HEUTE, 'kraft-vorschlag');
  const { dok, seite } = mitFeedback(daten);
  seite.rueckmeldungenSetzen({ zustand: 'laden' });
  kraftAufklappen(dok);
  assert.equal(imTraining(dok, 'gewicht-zahl--unbekannt').length, 4, 'Bankdrücken, Rudern, Einarmig, Carry');
  assert.match(lesbar(imTraining(dok, 'rahmen-unterkopf')[0].textContent), /Gewicht noch nicht bekannt/, 'Kombi im Unterkopf');
  assert.equal(imTraining(dok, 'zeile-grund').length, 0);
  assert.equal(imTraining(dok, 'gewichte-fehler').length, 0, 'beim Laden kein Satz');
  seite.rueckmeldungenSetzen({ zustand: 'fehler' });
  const fehler = imTraining(dok, 'gewichte-fehler');
  assert.deepEqual(fehler.map((e) => lesbar(e.textContent)), ['Hinweis: Deine letzten Gewichte lassen sich gerade nicht laden.']);
  assert.ok(fehler[0].classList.contains('warnung'), 'bernstein mit «!»');
  // Direkt nach dem Satz zum «?», in derselben Zeile
  const zeile = imTraining(dok, 'zeile').find((z) => z.children.includes(fehler[0]));
  const stelle = zeile.children.indexOf(fehler[0]);
  assert.ok(zeile.children[stelle - 1].classList.contains('info'));
  // Ohne Übung mit Kennung kein Satz (normaler Testplan, Dienstag)
  const normal = mitFeedback();
  normal.seite.rueckmeldungenSetzen({ zustand: 'fehler' });
  kraftAufklappen(normal.dok);
  assert.equal(imTraining(normal.dok, 'gewichte-fehler').length, 0);
  // Wieder da: Vorschläge
  seite.rueckmeldungenSetzen({ zustand: 'da', daten: daten.rueckmeldungen });
  kraftAufklappen(dok);
  assert.equal(imTraining(dok, 'gewichte-fehler').length, 0);
  assert.equal(imTraining(dok, 'gewicht-zahl--unbekannt').length, 1);
});

test('6-6: Hinweis nach Schmerzen über heute und kommenden Tagen, nicht an vergangenen und nicht am Ruhetag', () => {
  const { dok } = mitFeedback(testdatenErstellen(HEUTE, 'kraft-schmerzen'));
  assert.deepEqual(schmerzHinweis(dok), [`Hinweis: Du hast am Dienstag ${HINWEIS_REST}`]);
  // Er steht unter «Heute», vor der ersten Einheit
  const kinder = dok.getElementById('training').children;
  assert.ok(kinder[0].classList.contains('training-tag'));
  assert.ok(kinder[1].classList.contains('schmerz-hinweis'));
  assert.ok(kinder[2].classList.contains('einheit'));
  assert.ok(kinder[1].classList.contains('warnung'));
  tagIn(dok, '2027-01-01').click();
  assert.equal(schmerzHinweis(dok).length, 1, 'kommender Tag');
  tagIn(dok, '2027-01-02').click();
  assert.equal(schmerzHinweis(dok).length, 0, 'Ruhetag');
  tagIn(dok, '2026-12-29').click();
  assert.equal(schmerzHinweis(dok).length, 0, 'vergangener Tag');
  // Am Dienstag selbst: nie mehr, mit Grund
  const [, , bank] = kraftAufklappen(dok);
  assert.equal(zeileLesen(bank).gewicht, '50 kg');
  assert.deepEqual(grundIn(bank), ['Letztes Mal 50 kg. Du hast Schmerzen oder krank gemeldet, darum nicht mehr.']);
});

test('6-6: Feedback mit Schmerzen gespeichert → sofort Hinweis «heute» und nie mehr bei derselben Übung am selben Tag', () => {
  const druecken = (id, titel) => ({
    id,
    datum: HEUTE,
    art: 'kraft',
    titel,
    schritte: [{
      text: 'Erfundenes Drücken', uebung: 'erfunden-druecken', runden: 3, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg: null }, steigerung: 2.5,
    }],
  });
  const frueher = {
    schluessel: 'rueckmeldung/2026-12-24_erfunden-frueher',
    daten: {
      schema: 1,
      datum: '2026-12-24',
      einheitId: 'erfunden-frueher',
      anstrengung: 7,
      schmerzen: false,
      uebungen: [{ uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 50, von: 6, bis: 8, ergebnis: 'oben' }],
      gespeichert: '2026-12-24T18:00:00.000Z',
    },
  };
  const { dok, gespeichert } = mitFeedback(mitPlan([druecken('erfunden-morgen', 'Erfunden Morgen'), druecken('erfunden-abend', 'Erfunden Abend')], { rueckmeldungen: [frueher] }));
  hauptknopf(dok).click();
  assert.deepEqual(imTraining(dok, 'gewicht-zahl').map((e) => lesbar(e.kinder[0].textContent)), ['52,5', '52,5']);
  assert.equal(schmerzHinweis(dok).length, 0);

  feedbackKnoepfe(dok)[0].click(); // Morgen
  imTraining(dok, 'skala-wert')[4].click();
  imTraining(dok, 'schalter')[0].click();
  knopfMitText(dok, 'Feedback speichern').click();
  assert.equal(gespeichert.length, 1);
  assert.equal(gespeichert[0].dokument.schmerzen, true);
  assert.deepEqual(schmerzHinweis(dok), [`Hinweis: Du hast heute ${HINWEIS_REST}`]);
  if (schritteBereich(dok).hidden) hauptknopf(dok).click();
  const abend = imTraining(dok, 'schritte-einheit')[1];
  assert.equal(lesbar(abend.finden((e) => e.classList.contains('gewicht-zahl'))[0].kinder[0].textContent), '50', 'nie mehr');
  assert.deepEqual(abend.finden((e) => e.classList.contains('zeile-grund')).map((e) => lesbar(e.textContent)),
    ['Letztes Mal 50 kg. Du hast Schmerzen oder krank gemeldet, darum nicht mehr.']);
});

// Spec 006, Teil 6-7: Jeder Weg, der das Formular zumacht, beendet das Zuhören. Späte Worte landen
// nie in einem anderen Formular. Die Schnittstelle «dictation» ist nachgebaut.
/** Startseite mit Verteiler und nachgebautem «dictation», Formular offen, Mikrofon an. */
function mitDiktat({ heute = HEUTE, tag = null, speichern = null, aufklappen = false } = {}) {
  const nachbau = diktatNachbauen();
  const diktat = diktatErstellen();
  diktat.setzen(nachbau.api);
  const dok = dokumentErstellen(kennungenAus(geruest));
  let seite = null;
  const feedback = {
    jetzt: () => new Date('2026-12-31T17:00:00.000Z'),
    diktat,
    speichern: speichern ?? ((schluessel, dokument) => seite.gespeichertMelden({ schluessel, dokument })),
  };
  seite = startseiteAufbauen(dok, testdatenErstellen(heute), heute, { feedback });
  if (tag) tagIn(dok, tag).click();
  if (aufklappen) hauptknopf(dok).click(); // Training ansehen
  feedbackKnoepfe(dok)[0].click();
  const zuhoeren = () => {
    imTraining(dok, 'sprechen-knopf')[0].click();
    nachbau.zustand('listening');
  };
  zuhoeren();
  return { dok, nachbau, diktat, seite, zuhoeren };
}

/** Nach dem Schliessen: stop() kam, späte Worte stehen in keinem Formular. */
function zuhoerenBeendet(t, wofuer) {
  assert.deepEqual(t.nachbau.aufrufe.at(-1), ['stop'], `${wofuer}: stop() fehlt`);
  t.nachbau.sagen(' Spät erfunden.');
  t.nachbau.zustand('idle', 'stopped');
  for (const notiz of imTraining(t.dok, 'notiz')) assert.doesNotMatch(notiz.value, /Spät erfunden/, wofuer);
  // Auch ein danach geöffnetes Formular bekommt sie nicht
  const knopf = feedbackKnoepfe(t.dok).find((k) => k.getAttribute('aria-disabled') !== 'true');
  if (knopf) {
    knopf.click();
    t.nachbau.sagen(' Noch später erfunden.');
    for (const notiz of imTraining(t.dok, 'notiz')) assert.equal(notiz.value.includes('erfunden.'), false, wofuer);
  }
}

test('6-7: «Abbrechen» ohne Worte schliesst sofort und beendet das Zuhören', () => {
  const t = mitDiktat();
  knopfMitText(t.dok, 'Abbrechen').click();
  assert.equal(formulare(t.dok).length, 0);
  zuhoerenBeendet(t, 'Abbrechen');
});

test('6-7: gesprochener Text zählt als Eingabe: «Abbrechen» fragt, «Verwerfen» beendet das Zuhören', () => {
  const t = mitDiktat();
  t.nachbau.sagen(' Erfunden gesprochen.');
  knopfMitText(t.dok, 'Abbrechen').click();
  assert.ok(frageSteht(t.dok), 'Abbrechen nach Sprechen: die Frage steht');
  assert.equal(formulare(t.dok).length, 1);
  // Solange die Frage steht, ist das Formular offen: Das Zuhören läuft weiter
  assert.equal(t.nachbau.aufrufe.filter(([n]) => n === 'stop').length, 0);
  knopfMitText(t.dok, 'Verwerfen').click();
  assert.equal(formulare(t.dok).length, 0);
  zuhoerenBeendet(t, 'Verwerfen');
});

test('6-7: anderer Tag, «Training schliessen», «Kurs fällt aus?» und ein anderes Formular beenden das Zuhören', () => {
  const tagWechsel = mitDiktat();
  tagIn(tagWechsel.dok, '2026-12-30').click();
  assert.equal(formulare(tagWechsel.dok).length, 0);
  zuhoerenBeendet(tagWechsel, 'anderer Tag');

  const schliessen = mitDiktat({ aufklappen: true });
  knopfMitText(schliessen.dok, 'Training schliessen').click();
  assert.equal(formulare(schliessen.dok).length, 0);
  zuhoerenBeendet(schliessen, 'Training schliessen');

  const kurs = mitDiktat({ heute: '2026-12-30' });
  imTraining(kurs.dok, 'ausweich-knopf')[0].click();
  assert.equal(formulare(kurs.dok).length, 0);
  zuhoerenBeendet(kurs, 'Kurs fällt aus?');

  const anderes = mitDiktat({ tag: '2026-12-30' });
  feedbackKnoepfe(anderes.dok)[0].click(); // Mobilität
  assert.equal(imTraining(anderes.dok, 'formular-einheit')[0].textContent, 'Mobilität');
  assert.deepEqual(anderes.nachbau.aufrufe.at(-1), ['stop']);
  anderes.nachbau.sagen(' Spät erfunden.');
  assert.equal(imTraining(anderes.dok, 'notiz')[0].value, '', 'nicht im Formular der Mobilität');
});

test('6-7: mit Worten und anderem Tag erst nach «Verwerfen» zu, dann beendet', () => {
  const t = mitDiktat();
  t.nachbau.sagen(' Erfunden gesprochen.');
  tagIn(t.dok, '2026-12-30').click();
  frageGestellt(t.dok, 'anderer Tag nach Sprechen');
  knopfMitText(t.dok, 'Verwerfen').click();
  zuhoerenBeendet(t, 'anderer Tag mit Verwerfen');
});

test('6-7: «Feedback speichern» beim Zuhören wartet auf die letzten Worte, speichert sie mit und schliesst', async () => {
  const gesendet = [];
  let seiteRef = null;
  const t = mitDiktat({
    speichern: (schluessel, dokument) => {
      gesendet.push(dokument);
      seiteRef.gespeichertMelden({ schluessel, dokument });
    },
  });
  seiteRef = t.seite;
  imTraining(t.dok, 'skala-wert')[6].click();
  t.nachbau.sagen(' Erfunden gesprochen.');
  imTraining(t.dok, 'hauptknopf').find((k) => k.textContent === 'Feedback speichern').click();
  assert.deepEqual(t.nachbau.aufrufe.at(-1), ['stop']);
  await new Promise((ja) => setImmediate(ja));
  assert.equal(gesendet.length, 1);
  assert.equal(gesendet[0].notiz, 'Erfunden gesprochen.');
  assert.equal(formulare(t.dok).length, 0);
  t.nachbau.sagen(' Spät erfunden.');
  feedbackKnoepfe(t.dok)[0].click(); // Feedback ändern
  assert.equal(imTraining(t.dok, 'notiz')[0].value, 'Erfunden gesprochen.');
});

// Spec 007, Teil 7-2: Ein neuer Stand der Auswertungen wartet, solange Formular oder Training offen
// sind (Abschnitte 1 und 4). Ohne Anzeige der Auswertung (die kommt mit 7-3) sieht man das daran,
// ob die Einheit neu gebaut wird. Alle Daten sind erfunden.
test('Spec 007: ohne offenes Formular oder Training baut ein neuer Stand der Auswertungen neu, der Fokus bleibt', () => {
  const { dok, seite } = mitFeedback();
  const vorher = ersteZeile(dok);
  hauptknopf(dok).focus();
  seite.auswertungenSetzen({ zustand: 'fehler' });
  assert.notEqual(ersteZeile(dok), vorher, 'neu gebaut');
  assert.equal(dok.activeElement, hauptknopf(dok), 'Fokus bleibt auf «Training ansehen»');
  const danach = ersteZeile(dok);
  seite.auswertungenSetzen({ zustand: 'fehler' });
  assert.equal(ersteZeile(dok), danach, 'derselbe Fehler baut nichts neu');
});

test('Spec 007: bei offenem Formular wartet ein neuer Stand der Auswertungen; Formular und Fokus bleiben', () => {
  const { dok, seite } = mitFeedback();
  const notiz = formularAusfuellen(dok);
  notiz.focus();
  const formular = formulare(dok)[0];
  seite.auswertungenSetzen({ zustand: 'da', daten: [] });
  seite.auswertungenSetzen({ zustand: 'fehler' });
  assert.equal(formulare(dok)[0], formular, 'dasselbe Formular');
  assert.equal(notiz.value, 'Erfundene Notiz');
  assert.equal(dok.activeElement, notiz);
});

test('Spec 007: bei offenem Training wartet ein neuer Stand; nach «Training schliessen» gilt er, Fokus auf dem Knopf', () => {
  const { dok, seite } = mitFeedback();
  hauptknopf(dok).click();
  assert.equal(hauptknopf(dok).textContent, 'Training schliessen');
  const vorher = ersteZeile(dok);
  seite.auswertungenSetzen({ zustand: 'fehler' });
  assert.equal(ersteZeile(dok), vorher, 'solange das Training offen ist, nichts neu');
  assert.equal(hauptknopf(dok).textContent, 'Training schliessen');
  hauptknopf(dok).focus();
  hauptknopf(dok).click();
  assert.notEqual(ersteZeile(dok), vorher, 'nach dem Schliessen gilt der wartende Stand');
  assert.equal(hauptknopf(dok).textContent, 'Training ansehen');
  assert.equal(dok.activeElement, hauptknopf(dok));
  // Ohne wartenden Stand baut «Training schliessen» nichts neu
  hauptknopf(dok).click();
  const offen = ersteZeile(dok);
  hauptknopf(dok).click();
  assert.equal(ersteZeile(dok), offen);
});

test('Spec 007: in einer neuen Woche gilt ein alter Ladefehler der Auswertungen nicht mehr', () => {
  const { dok, seite } = mitFeedback();
  seite.auswertungenSetzen({ zustand: 'fehler' });
  // Gleiche Woche: der Fehler bleibt, derselbe Fehler baut nichts neu
  seite.heuteSetzen('2027-01-01');
  const gleicheWoche = ersteZeile(dok);
  seite.auswertungenSetzen({ zustand: 'fehler' });
  assert.equal(ersteZeile(dok), gleicheWoche);
  // Neue Woche: der Stand ist wieder «laden», ein neuer Fehler baut darum neu
  seite.heuteSetzen('2027-01-04');
  const neueWoche = ersteZeile(dok);
  seite.auswertungenSetzen({ zustand: 'fehler' });
  assert.notEqual(ersteZeile(dok), neueWoche);
});
