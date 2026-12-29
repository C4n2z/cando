// Tests für das Körperbild (Spec 005, Abschnitt 3). Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BELASTUNG_SATZ, BEREICHE } from '../src/belastung.js';
import { FIGUR_HINTEN, FIGUR_VORNE, figurenBestimmen } from '../src/koerperbild.js';
import { startseiteAufbauen } from '../src/startseite.js';
import { ausweichStattKurs, testdatenErstellen } from '../src/testdaten.js';
import { dokumentErstellen, kennungenAus } from './hilfen/mini-dom.js';

const geruest = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const HEUTE = '2026-12-31';
const MI = '2026-12-30';

function aufbauen(daten) {
  const dok = dokumentErstellen(kennungenAus(geruest));
  startseiteAufbauen(dok, daten, HEUTE);
  return dok;
}
const mitPlan = (einheiten) => ({ plan: { schema: 1, einheiten } });
const klasse = (name) => (e) => e.classList.contains(name);
const tagWaehlen = (dok, iso) => dok.getElementById('woche').children.find((t) => t.getAttribute('data-datum') === iso).click();
const hauptknopf = (dok) => dok.getElementById('training').finden(klasse('hauptknopf'))[0];
const bilder = (dok) => dok.getElementById('training').finden(klasse('koerperbild'));
const zeilenText = (bild) => bild.finden(klasse('koerperbild-zeile')).map((z) => z.textContent);

const SCHRITT = { text: 'Erfundener Schritt', dauerMin: 10 };

test('Figuren: vorne und hinten genau die Bereiche der Spec, alles andere immer grau', () => {
  const bereiche = (formen) => new Set(formen.map((f) => f.bereich).filter(Boolean));
  assert.deepEqual([...bereiche(FIGUR_VORNE)].sort(),
    ['bauch', 'bizeps', 'brust', 'oberschenkel', 'schultern', 'unterarme']);
  assert.deepEqual([...bereiche(FIGUR_HINTEN)].sort(),
    ['beinrueckseite', 'gesaess', 'ruecken', 'schultern', 'trizeps', 'unterarme', 'unterruecken', 'waden']);
  // Jeder Bereich der Spec kommt in mindestens einer Figur vor
  const alle = new Set([...bereiche(FIGUR_VORNE), ...bereiche(FIGUR_HINTEN)]);
  for (const { schluessel } of BEREICHE) assert.ok(alle.has(schluessel), schluessel);
  // Kopf, Hals, Hände, Hüfte, Knie, Schienbeine, Füsse: ohne Bereich, also grau
  assert.equal(FIGUR_VORNE.filter((f) => !f.bereich).length, 11);
  assert.equal(FIGUR_HINTEN.filter((f) => !f.bereich).length, 8);
});

test('figurenBestimmen: Stufen 1 und 2 färben ihren Bereich, alles andere bleibt 0', () => {
  const alleStufen = Object.fromEntries(BEREICHE.map(({ schluessel }) => [schluessel, 2]));
  const { vorne, hinten } = figurenBestimmen(alleStufen);
  const stufen = (formen, quelle) => formen.map((f, i) => [quelle[i].bereich, f.stufe]);
  for (const [bereich, stufe] of [...stufen(vorne, FIGUR_VORNE), ...stufen(hinten, FIGUR_HINTEN)]) {
    assert.equal(stufe, bereich ? 2 : 0, String(bereich));
  }
  const etwas = figurenBestimmen({ unterruecken: 1, brust: 3, waden: '2', bauch: 2 });
  const stufeVon = (formen, quelle, bereich) => formen.filter((_, i) => quelle[i].bereich === bereich).map((f) => f.stufe);
  assert.deepEqual(stufeVon(etwas.hinten, FIGUR_HINTEN, 'unterruecken'), [1]);
  assert.deepEqual(stufeVon(etwas.vorne, FIGUR_VORNE, 'brust'), [0], 'ungültige Stufe wird grau');
  assert.deepEqual(stufeVon(etwas.hinten, FIGUR_HINTEN, 'waden'), [0, 0]);
  assert.deepEqual(stufeVon(etwas.vorne, FIGUR_VORNE, 'bauch'), [2]);
  assert.ok(figurenBestimmen(null).vorne.every((f) => f.stufe === 0));
});

test('Körperbild: nach «Training ansehen» ganz oben, Worte, Satz und zwei Figuren (Kriterium 7)', () => {
  const dok = aufbauen(mitPlan([{
    datum: HEUTE, titel: 'Erfundene Einheit', belastung: { oberschenkel: 2, gesaess: 2, ruecken: 1, schultern: 1 }, schritte: [SCHRITT],
  }]));
  const schritte = dok.getElementById('schritte');
  assert.equal(schritte.hidden, true, 'zugeklappt bleibt die Startseite, wie sie ist');
  hauptknopf(dok).click();
  const [bild] = bilder(dok);
  const einheit = schritte.finden(klasse('schritte-einheit'))[0];
  assert.equal(einheit.children[0], bild, 'vor den Schritten');
  assert.ok(einheit.children[1].classList.contains('schritte-liste'));
  assert.deepEqual(zeilenText(bild), ['Viel: Gesäss, Oberschenkel', 'Etwas: Schultern, Rücken']);
  assert.equal(bild.finden(klasse('koerperbild-satz'))[0].textContent, BELASTUNG_SATZ);
  assert.equal(bild.finden(klasse('nur-vorlesen'))[0].textContent, 'Belastung dieser Einheit: ');
  // Zeichen nur fürs Auge, «viel» und «etwas» verschieden
  const zeichen = bild.finden(klasse('belastung-zeichen'));
  assert.deepEqual(zeichen.map((z) => z.className), ['belastung-zeichen belastung-zeichen--viel', 'belastung-zeichen belastung-zeichen--etwas']);
  assert.ok(zeichen.every((z) => z.getAttribute('aria-hidden') === 'true' && z.textContent === ''));
  assert.equal(bild.finden((e) => e.tagName === 'SVG').length, 2);
});

test('Körperbild: nur «Etwas» ohne «Viel»-Zeile, nur «Viel» ohne «Etwas»-Zeile', () => {
  const zeilen = (belastung) => {
    const dok = aufbauen(mitPlan([{ datum: HEUTE, titel: 'Erfundene Einheit', belastung, schritte: [SCHRITT] }]));
    return zeilenText(bilder(dok)[0]);
  };
  assert.deepEqual(zeilen({ waden: 1 }), ['Etwas: Waden']);
  assert.deepEqual(zeilen({ unterruecken: 2 }), ['Viel: unterer Rücken']);
});

test('Kriterium 9: Figuren für Vorlesegeräte versteckt, ohne Text, Farbe nur über feste Klassen', () => {
  const dok = aufbauen(mitPlan([{
    datum: HEUTE, titel: 'Erfundene Einheit', belastung: { brust: 2, waden: 1 }, schritte: [SCHRITT],
  }]));
  const figuren = bilder(dok)[0].finden((e) => e.tagName === 'SVG');
  for (const svg of figuren) {
    assert.equal(svg.getAttribute('aria-hidden'), 'true');
    assert.equal(svg.getAttribute('role'), null, 'kein role="img"');
    assert.equal(svg.namespaceURI, ['http:', '', 'www.w3.org', '2000', 'svg'].join('/'));
    assert.equal(svg.textContent, '', 'kein Text in der Figur');
    for (const form of svg.children) {
      assert.match(form.getAttribute('class'), /^kb-form kb-form--[012]$/);
      assert.equal(form.getAttribute('fill'), null, 'keine Farbe als Attribut');
    }
  }
  const stufen = figuren.flatMap((svg) => svg.children.map((f) => f.getAttribute('class').slice(-1)));
  assert.equal(stufen.filter((s) => s === '2').length, 1, 'Brust ist ein Pfad');
  assert.equal(stufen.filter((s) => s === '1').length, 2, 'Waden links und rechts');
});

test('Kriterium 6: ohne oder mit ungültiger Belastung kein Körperbild und kein leeres Element', () => {
  for (const belastung of [undefined, null, 'kaputt', [], { knie: 2 }, { brust: 0, bauch: 'viel' }]) {
    const dok = aufbauen(mitPlan([{ datum: HEUTE, titel: 'Erfundene Einheit', belastung, schritte: [SCHRITT] }]));
    hauptknopf(dok).click();
    const training = dok.getElementById('training');
    assert.equal(bilder(dok).length, 0, JSON.stringify(belastung));
    assert.equal(training.finden((e) => e.tagName === 'SVG').length, 0);
    assert.equal(training.finden((e) => e.className.startsWith('koerperbild')).length, 0);
    assert.ok(!training.textContent.includes(BELASTUNG_SATZ), 'kein Satz');
    const einheit = training.finden(klasse('schritte-einheit'))[0];
    assert.ok(einheit.children[0].classList.contains('schritte-liste'), 'die Schritte beginnen direkt');
  }
});

test('Zwei Einheiten an einem Tag: jede hat ihr eigenes Körperbild unter ihrem Titel', () => {
  const dok = aufbauen(mitPlan([
    { datum: HEUTE, titel: 'Erfundene Einheit A', belastung: { oberschenkel: 2 }, schritte: [SCHRITT] },
    { datum: HEUTE, titel: 'Erfundene Einheit B', schritte: [SCHRITT] },
    { datum: HEUTE, titel: 'Erfundene Einheit C', belastung: { bizeps: 1 }, schritte: [SCHRITT] },
  ]));
  hauptknopf(dok).click();
  const einheiten = dok.getElementById('schritte').finden(klasse('schritte-einheit'));
  const zusammen = einheiten.map((e) => [
    e.children[0].textContent,
    e.children[1].classList.contains('koerperbild') ? zeilenText(e.children[1]) : null,
  ]);
  assert.deepEqual(zusammen, [
    ['Erfundene Einheit A', ['Viel: Oberschenkel']],
    ['Erfundene Einheit B', null],
    ['Erfundene Einheit C', ['Etwas: Bizeps']],
  ]);
});

test('Belastung ohne Schritte zählt als Inhalt: Knopf, dann Körperbild und der Satz, was fehlt', () => {
  const dok = aufbauen(mitPlan([{ datum: HEUTE, titel: 'Erfundene Einheit', belastung: { waden: 2 } }]));
  const knopf = hauptknopf(dok);
  assert.ok(knopf, '«Training ansehen» ist da');
  knopf.click();
  const einheit = dok.getElementById('schritte').finden(klasse('schritte-einheit'))[0];
  assert.ok(einheit.children[0].classList.contains('koerperbild'));
  assert.ok(einheit.children[1].classList.contains('info'));
  assert.match(einheit.children[1].textContent, /noch keine Schritte da/);
  // Ganz ohne Inhalt bleibt es wie bisher: kein Knopf
  assert.equal(hauptknopf(aufbauen(mitPlan([{ datum: HEUTE, titel: 'Erfundene Einheit' }]))), undefined);
});

test('Kurs fällt aus: Körperbild des Ausweichtrainings, ohne eigene Belastung keines', () => {
  const kurs = (ausweich) => mitPlan([{
    id: 'erfunden-kurs', datum: HEUTE, art: 'kurs', titel: 'Erfundener Kurs', belastung: { brust: 2 }, schritte: [SCHRITT], ausweich,
  }]);
  const umschalten = (dok) => dok.getElementById('training').finden(klasse('ausweich-knopf'))[0].click();
  const mit = aufbauen(kurs({ titel: 'Erfundenes Ausweichtraining', belastung: { waden: 1 }, schritte: [SCHRITT] }));
  assert.deepEqual(zeilenText(bilder(mit)[0]), ['Viel: Brust']);
  umschalten(mit);
  assert.deepEqual(zeilenText(bilder(mit)[0]), ['Etwas: Waden']);
  const ohne = aufbauen(kurs({ titel: 'Erfundenes Ausweichtraining', schritte: [SCHRITT] }));
  umschalten(ohne);
  assert.equal(bilder(ohne).length, 0, 'die Belastung des Kurses wird nie übernommen');
});

test('ausweichStattKurs: übernimmt nie Belastung, «Warum?», Quellen oder Herkunft des Kurses', () => {
  const kurs = {
    id: 'erfunden-kurs', datum: MI, art: 'kurs', kurz: 'Kurs', titel: 'Erfundener Kurs', erledigt: true,
    belastung: { brust: 2 }, warum: 'Erfundener Grund.', quellen: [{ text: 'Erfundene Quelle' }], herkunft: 'cando',
    ausweich: { titel: 'Erfundenes Ausweichtraining', schritte: [SCHRITT] },
  };
  const statt = ausweichStattKurs(kurs);
  for (const feld of ['belastung', 'warum', 'quellen', 'herkunft', 'ausweich']) assert.ok(!(feld in statt), feld);
  assert.equal(statt.titel, 'Erfundenes Ausweichtraining');
  assert.deepEqual([statt.id, statt.datum, statt.erledigt], ['erfunden-kurs', MI, true]);
  assert.deepEqual(ausweichStattKurs({ ...kurs, ausweich: { ...kurs.ausweich, belastung: { waden: 1 } } }).belastung, { waden: 1 });
});

test('Testdaten: Ausweich-Fälle zeigen eigene Belastungen, die Fälle ohne Schritte keine', () => {
  const mittwoch = (fall) => testdatenErstellen(HEUTE, fall).plan.einheiten.filter((e) => e.datum === MI);
  const kurs = mittwoch('normal')[0];
  for (const fall of ['runde-mit-teilen', 'lange-stufe', 'lange-namen', 'runde-mit-koerperbild']) {
    assert.notDeepEqual(mittwoch(fall)[0].belastung, kurs.belastung, fall);
  }
  assert.deepEqual(mittwoch('runde-mit-teilen')[0].belastung, kurs.ausweich.belastung);
  for (const fall of ['ohne-schritte', 'kurs-ohne-schritte']) {
    assert.ok(mittwoch(fall).every((e) => e.belastung === undefined), fall);
  }
  assert.equal(mittwoch('gemischt')[1].belastung, undefined);
  // Lange Aufzählung: sechs Bereiche bei «Etwas»
  const sechs = Object.values(mittwoch('runde-mit-koerperbild')[0].belastung).filter((s) => s === 1);
  assert.equal(sechs.length, 6);
});

test('Testdaten: heute (Lockerer Lauf) ohne Belastung zeigt kein Körperbild', () => {
  const dok = aufbauen(testdatenErstellen(HEUTE));
  hauptknopf(dok).click();
  assert.equal(bilder(dok).length, 0);
  tagWaehlen(dok, MI);
  hauptknopf(dok).click();
  assert.equal(bilder(dok).length, 2, 'Kurs und Mobilität je mit eigenem Körperbild');
});
