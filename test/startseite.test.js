// Tests der Anzeige mit der DOM-Nachbildung aus test/hilfen/mini-dom.js.
// Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { STARTGEWICHT_SATZ } from '../src/schritt.js';
import { startseiteAufbauen } from '../src/startseite.js';
import { testdatenErstellen } from '../src/testdaten.js';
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
  assert.deepEqual(imTraining(dok, 'schritt-text').map((e) => e.textContent), ['Ruhig laufen, du kannst dabei sprechen']);
  assert.deepEqual(imTraining(dok, 'angabe-haupt').map((e) => lesbar(e.textContent)),
    ['45 min', 'ca. 5:40–6:00/km ca. 10,0–10,6 km/h']);
  assert.deepEqual(imTraining(dok, 'angabe').map((e) => lesbar(e.textContent)), ['Puls 130–145 bpm']);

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
  assert.ok(einheiten[0].finden((k) => k.classList.contains('schritt')).length > 0);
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
  const schritte = imTraining(dok, 'schritt');
  assert.equal(schritte.length, 3);
  const tempo = schritte[1];
  const haupt = (e) => e.finden((k) => k.classList.contains('angabe-haupt')).map((k) => lesbar(k.textContent));
  const rest = (e) => e.finden((k) => k.classList.contains('angabe')).map((k) => lesbar(k.textContent));
  assert.deepEqual(haupt(tempo), ['3 × 3 km', '4:45–4:50/km 12,4–12,6 km/h', '1 % Steigung']);
  assert.deepEqual(rest(tempo), ['Anstrengung 7–8 von 10', 'Pause 3 min, locker traben']);
  // Pace und km/h sind zwei Stücke, die je nie innen umbrechen, auf zwei eigenen Zeilen ohne «·»
  const stuecke = tempo.finden((k) => k.classList.contains('angabe-stueck')).map((k) => lesbar(k.textContent));
  assert.deepEqual(stuecke, ['3 × 3 km', '4:45–4:50/km', '12,4–12,6 km/h', '1 % Steigung']);
  assert.ok(stuecke.every((s) => !s.startsWith('·') && !s.endsWith('·')));
  const zeilen = tempo.finden((k) => k.classList.contains('angabe-zeile'));
  assert.deepEqual(zeilen.map((k) => lesbar(k.textContent)), ['4:45–4:50/km', '12,4–12,6 km/h']);
  assert.ok(zeilen[1].classList.contains('angabe-zeile--klein'), 'km/h etwas kleiner');
  assert.doesNotMatch(lesbar(tempo.textContent), /·/, 'beim Tempo steht kein «·»');
  assert.equal(imTraining(dok, 'schritte-liste')[0].getAttribute('role'), 'list');
});

test('Kraft: unbekanntes Gewicht ohne Zahl, Startgewicht-Satz genau einmal, «pro Hand» (Kriterium 5)', () => {
  const dok = aufbauen();
  tagIn(dok, '2026-12-29').click();
  hauptknopf(dok).click();
  const leer = imTraining(dok, 'angabe-haupt--leer');
  assert.deepEqual(leer.map((e) => e.textContent), ['Gewicht noch nicht bekannt']);
  assert.doesNotMatch(lesbar(dok.getElementById('training').textContent), /\b0\s?kg/);
  const saetze = imTraining(dok, 'info');
  assert.deepEqual(saetze.map((e) => e.textContent), [STARTGEWICHT_SATZ]);
  // Der Satz steht beim Schritt mit dem unbekannten Gewicht
  assert.match(imTraining(dok, 'schritt')[1].textContent, /^Rudern am Kabel.*Dieses Gewicht ist dein Startwert.$/);
  assert.match(lesbar(schritteBereich(dok).textContent), /32 kg pro Hand · Pro/);
});

test('Startgewicht-Satz einmal pro Einheit, auch bei mehreren unbekannten Gewichten und in Teilen', () => {
  const unbekannt = { gewicht: { kg: null } };
  const dok = aufbauen(mitPlan([
    { datum: HEUTE, titel: 'Erfunden A', schritte: [{ text: 'A1', ...unbekannt }, { text: 'A2', ...unbekannt }] },
    { datum: HEUTE, titel: 'Erfunden B', schritte: [{ text: 'B1', runden: 2, teile: [{ text: 'B1a', ...unbekannt }] }] },
  ]));
  hauptknopf(dok).click();
  assert.equal(imTraining(dok, 'info').length, 2);
  assert.equal(imTraining(dok, 'schritt').filter((e) => !e.classList.contains('schritt--teil'))
    .filter((e) => e.children.some((k) => k.classList.contains('info'))).length, 2);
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
    ['Beginne leicht und steigere, bis noch 4 saubere Wiederholungen möglich wären. Dieses Gewicht ist dein Startwert.']);
  assert.deepEqual(satz([{ text: 'Erfunden', ...unbekannt, reserve: { von: 1 } }]),
    ['Beginne leicht und steigere, bis noch 1 saubere Wiederholung möglich wäre. Dieses Gewicht ist dein Startwert.']);
  assert.deepEqual(satz([{ text: 'Erfunden', ...unbekannt }]), [STARTGEWICHT_SATZ], 'ohne Reserve bleibt 2');
  // Gewicht fehlt nur in einem Teil: dessen Reserve, sonst die des Schritts
  assert.match(satz([{ text: 'Runde', runden: 3, teile: [{ text: 'Teil', ...unbekannt, reserve: { von: 3, bis: 4 } }] }])[0], /noch 4 saubere/);
  assert.match(satz([{ text: 'Runde', runden: 3, reserve: { von: 3, bis: 4 }, teile: [{ text: 'Teil', ...unbekannt }] }])[0], /noch 4 saubere/);
});

test('Runde mit Teilen: Teile eingerückt mit eigenen Werten', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'runde-mit-teilen'));
  tagIn(dok, '2026-12-30').click();
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, 'Stationen ohne Kurs');
  hauptknopf(dok).click();
  const [teile] = imTraining(dok, 'teile');
  assert.equal(teile.tagName, 'UL');
  assert.equal(teile.getAttribute('role'), 'list');
  assert.deepEqual(teile.children.map((t) => t.children.map((k) => lesbar(k.textContent))), [
    ['Laufen', '1 km', 'ca. 5:00–5:15/km ca. 11,4–12,0 km/h'],
    ['Wall Balls', '20 Wiederholungen', '9 kg · Pro'],
    ['Sandbag Lunges', '20 m', '30 kg · Pro'],
  ]);
  assert.ok(teile.children.every((t) => t.classList.contains('schritt--teil')));
});

test('Testfall «lange-stufe»: lange Stufe als eigenes Stück, unbekanntes Gewicht im Teil, Satz einmal', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'lange-stufe'));
  tagIn(dok, '2026-12-30').click();
  hauptknopf(dok).click();
  const stuecke = imTraining(dok, 'angabe-stueck').map((e) => lesbar(e.textContent));
  assert.ok(stuecke.includes('Erfunden: Pro, alternativ Open mit leichterem Ball'));
  assert.deepEqual(imTraining(dok, 'angabe-haupt--leer').map((e) => e.textContent), ['Gewicht noch nicht bekannt']);
  assert.deepEqual(imTraining(dok, 'info').map((e) => e.textContent), [STARTGEWICHT_SATZ]);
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
  assert.deepEqual(imTraining(dok, 'schritt-text').map((e) => e.textContent), [boese, boese]);
  assert.equal(imTraining(dok, 'angabe')[0].textContent, boese);
});

test('Startseite liest den geprüften Plan: ungültige Werte fallen weg, der Rest erscheint (Kriterium 6)', () => {
  const dok = aufbauen(mitPlan([
    'kaputt',
    { datum: HEUTE, titel: 'Erfundener Lauf', schritte: [{ text: 'Erfunden', dauerMin: 'lang', pace: { vonSek: 285, bisSek: 290 } }] },
    { datum: '2027-01-11', titel: 'Erfunden, andere Woche' },
  ]));
  assert.deepEqual(imTraining(dok, 'training-titel').map((e) => e.textContent), ['Erfundener Lauf']);
  hauptknopf(dok).click();
  assert.deepEqual(imTraining(dok, 'angabe-haupt').map((e) => lesbar(e.textContent)), ['4:45–4:50/km 12,4–12,6 km/h']);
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
  assert.ok(imTraining(dok, 'teile').length === 1, 'Runde mit Teilen ist da');
  assert.ok(imTraining(dok, 'schritt-text').some((e) => e.textContent === 'Runde mit Stationen'));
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

test('Grosse Angabe mit mehreren Stücken: kein «·» als Text, Vorlesegeräte hören die Trennung', () => {
  const dok = aufbauen(mitPlan([{ datum: HEUTE, titel: 'Erfunden', schritte: [{ text: 'Erfunden', gewicht: { kg: 9, stufe: 'Pro' } }] }]));
  hauptknopf(dok).click();
  const [zeile] = imTraining(dok, 'angabe-haupt');
  assert.ok(zeile.classList.contains('angabe-haupt--stuecke'));
  const stuecke = zeile.children.filter((k) => k.classList.contains('angabe-stueck')).map((k) => lesbar(k.textContent));
  assert.deepEqual(stuecke, ['9 kg', 'Pro']);
  assert.ok(stuecke.every((s) => !s.includes('·')), 'der Punkt kommt aus stil.css');
  assert.equal(lesbar(zeile.textContent), '9 kg · Pro');
  const css = readFileSync(new URL('../src/stil.css', import.meta.url), 'utf8');
  assert.match(css, /\.angabe-haupt--stuecke \{[^}]*overflow-x: clip/, 'Punkt am Zeilenanfang wird weggeschnitten');
  assert.match(css, /\.angabe-stueck ~ \.angabe-stueck::before \{[^}]*content: '·' \/ ''/);
});
