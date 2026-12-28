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
const lesbar = (text) => text.replaceAll(' ', ' ').replaceAll('⁠', '');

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
  assert.deepEqual(imTraining(dok, 'schritt-dauer').map((e) => lesbar(e.textContent)),
    ['45 min · ca. 5:40–6:00/km · 10,0–10,6 km/h · Puls 130–145 bpm']);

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

test('Einheit ohne Schritte: aufgeklappt steht, dass sie fehlen', () => {
  const dok = aufbauen(mitPlan([{ datum: HEUTE, titel: 'Erfundene Einheit', dauerMin: 30 }]));
  hauptknopf(dok).click();
  assert.equal(imTraining(dok, 'schritte-liste').length, 0);
  assert.match(schritteBereich(dok).textContent, /noch keine Schritte hinterlegt/);
});

test('Kriterium 8: Titel und Schritte im Training bleiben Text', () => {
  const boese = '<img src=x onerror=alert(1)>';
  const dok = aufbauen(mitPlan([{ datum: HEUTE, titel: boese, dauerMin: 30, schritte: [{ text: boese, dauerMin: 5, hinweis: boese }] }]));
  hauptknopf(dok).click();
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, boese);
  assert.equal(imTraining(dok, 'schritt-text')[0].textContent, boese);
  assert.equal(lesbar(imTraining(dok, 'schritt-dauer')[0].textContent), `5 min · ${boese}`);
});

test('Startseite liest den geprüften Plan: ungültige Werte fallen weg, der Rest erscheint (Kriterium 6)', () => {
  const dok = aufbauen(mitPlan([
    'kaputt',
    { datum: HEUTE, titel: 'Erfundener Lauf', schritte: [{ text: 'Erfunden', dauerMin: 'lang', pace: { vonSek: 285, bisSek: 290 } }] },
    { datum: '2027-01-11', titel: 'Erfunden, andere Woche' },
  ]));
  assert.deepEqual(imTraining(dok, 'training-titel').map((e) => e.textContent), ['Erfundener Lauf']);
  hauptknopf(dok).click();
  assert.deepEqual(imTraining(dok, 'schritt-dauer').map((e) => lesbar(e.textContent)), ['4:45–4:50/km · 12,4–12,6 km/h']);
});

test('Plan zu neu: Satz der Spec statt «Noch kein Plan da», keine Kurzwörter', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE, 'zu-neu'));
  assert.equal(imTraining(dok, 'training-titel')[0].textContent, 'Neuere App nötig');
  assert.deepEqual(imTraining(dok, 'training-satz').map((e) => e.textContent),
    ['Dieser Plan braucht eine neuere Version der App.', 'Bitte Claude im Chat, CanDo neu zu veröffentlichen.']);
  assert.equal(dok.getElementById('tageszeile').textContent, 'Dieser Plan braucht eine neuere Version der App.');
  assert.match(tagIn(dok, HEUTE).textContent, /kein Plan/);
  assert.equal(dok.getElementById('training').finden((e) => e.tagName === 'BUTTON').length, 0);
});

test('Unbekanntes Gewicht: kein 0 kg, Satz zum Startgewicht einmal pro Einheit beim ersten Schritt (Kriterium 5)', () => {
  const dok = aufbauen();
  tagIn(dok, '2026-12-29').click();
  hauptknopf(dok).click();
  assert.match(lesbar(imTraining(dok, 'schritt-dauer')[1].textContent), /Gewicht noch nicht bekannt/);
  assert.doesNotMatch(lesbar(dok.getElementById('training').textContent), /0 kg/);
  const saetze = imTraining(dok, 'schritt-startgewicht');
  assert.deepEqual(saetze.map((e) => e.textContent), [STARTGEWICHT_SATZ]);
  assert.match(imTraining(dok, 'schritt')[1].textContent, /^Rudern am Kabel.*Dieses Gewicht ist dein Startwert.$/);
  assert.match(lesbar(dok.getElementById('training').textContent), /32 kg pro Hand · Pro/);

  const unbekannt = { gewicht: { kg: null } };
  const zwei = aufbauen(mitPlan([
    { datum: HEUTE, titel: 'Erfunden A', schritte: [{ text: 'A1', ...unbekannt }, { text: 'A2', ...unbekannt }] },
    { datum: HEUTE, titel: 'Erfunden B', schritte: [{ text: 'B1', runden: 2, teile: [{ text: 'B1a', ...unbekannt }] }] },
  ]));
  hauptknopf(zwei).click();
  assert.equal(imTraining(zwei, 'schritt-startgewicht').length, 2, 'einmal pro Einheit, auch aus Teilen');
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
