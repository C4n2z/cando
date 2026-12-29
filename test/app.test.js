// Tests für den Start der App (Spec 004, Abschnitte 1 und 2) mit der DOM-Nachbildung.
// claude.use("db") und die Uhr sind nachgebaut. Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { appStarten } from '../src/app.js';
import { LIVE_DATEN_SATZ } from '../src/kopf.js';
import { WARTEZEIT_MS } from '../src/planspeicher.js';
import { testdatenErstellen } from '../src/testdaten.js';
import { dokumentErstellen, kennungenAus } from './hilfen/mini-dom.js';

const geruest = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

/** Wartet, bis alle offenen Versprechen (Promises) erledigt sind. */
const warten = () => new Promise((fertig) => { setImmediate(fertig); });

/** Erfundener Plan der Woche um «iso», eingefroren wie aus dem Datenspeicher. */
const erfundenerPlan = (iso) => JSON.parse(JSON.stringify(testdatenErstellen(iso).plan));
const schnappschuss = (daten) => Object.freeze({ exists: daten !== null, metadata: { fromCache: false }, data: () => daten ?? undefined });

/**
 * App im Artefakt mit nachgebautem claude.
 * «antwort(schluessel)» liefert, was get() gibt; «speicher: null» lässt claude.use null liefern.
 * Die Uhr läuft nur mit «vorspulen».
 */
function artefakt(antwort, { start = new Date(2026, 11, 31, 9, 0), speicher } = {}) {
  let zeit = start.getTime();
  let nummer = 0;
  const uhren = new Map();
  const gelesen = [];
  const db = { doc: (schluessel) => ({ get: async () => { gelesen.push(schluessel); return antwort(schluessel); } }) };
  const fenster = {
    claude: { use: async () => (speicher === undefined ? db : speicher) },
    setTimeout: (f, ms) => { nummer += 1; uhren.set(nummer, { f, bis: zeit + ms }); return nummer; },
    clearTimeout: (id) => { uhren.delete(id); },
  };
  const dokument = dokumentErstellen(kennungenAus(geruest));
  appStarten({ dokument, fenster, jetzt: () => new Date(zeit) });
  const t = {
    dokument,
    gelesen,
    training: () => dokument.getElementById('training'),
    text: () => dokument.getElementById('training').textContent,
    hauptknopf: () => dokument.getElementById('training').finden((e) => e.classList.contains('hauptknopf'))[0],
    tag: (iso) => dokument.getElementById('woche').children.find((k) => k.getAttribute('data-datum') === iso),
    vorspulen(ms) {
      zeit += ms;
      for (const [id, uhr] of [...uhren]) if (uhr.bis <= zeit) { uhren.delete(id); uhr.f(); }
    },
  };
  return t;
}

test('Artefakt: «Plan wird geladen», dann der Plan; Kopf ohne Tagesform, keine Karten, kein Hinweis', async () => {
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')));
  assert.equal(t.text(), 'Plan wird geladen');
  assert.equal(t.dokument.getElementById('tageszeile').textContent, 'Plan wird geladen');
  const tage = () => t.dokument.getElementById('woche').children;
  assert.ok(tage().every((k) => !k.textContent.includes('–') && !k.textContent.includes('kein Plan')), 'beim Laden kein «–»');
  assert.match(t.tag('2026-12-31').textContent, /Donnerstag, heute, Plan wird geladen$/);
  assert.equal(t.dokument.documentElement.dataset.umgebung, 'artefakt');
  assert.equal(t.dokument.getElementById('karten-bereich').hidden, true);
  assert.equal(t.dokument.getElementById('hinweis').hidden, true);
  assert.equal(t.dokument.getElementById('empfehlung-titel').textContent, 'Noch keine Tagesform');
  assert.equal(t.dokument.getElementById('empfehlung-satz').textContent, LIVE_DATEN_SATZ);
  assert.equal(t.dokument.getElementById('ring-zahl').textContent, 'Keine Daten');

  await warten();
  assert.deepEqual(t.gelesen, ['plan/2026-12-28']);
  assert.match(t.text(), /^Heute/);
  assert.match(t.text(), /Lockerer Lauf/);
  assert.equal(t.tag('2026-12-30').textContent.startsWith('Mi'), true);
  assert.equal(t.dokument.activeElement, null, 'beim ersten Laden bleibt der Fokus, wo er ist');
});

test('Artefakt: Plan fehlt → Satz der Spec und wen man fragt, kein Knopf', async () => {
  const t = artefakt(() => schnappschuss(null));
  await warten();
  assert.equal(t.text(), 'Noch kein Plan daFür diese Woche ist noch kein Plan da.Frag Claude im Chat danach.');
  assert.equal(t.hauptknopf(), undefined);
  assert.equal(t.dokument.getElementById('tageszeile').textContent, 'Für diese Woche ist noch kein Plan da.');
  assert.match(t.tag('2026-12-31').textContent, /–Donnerstag, heute, kein Plan$/, 'Plan fehlt sicher: «–» und «kein Plan»');
});

test('Artefakt: Dokument fehlt nur im Zwischenspeicher → Ladefehler mit «Nochmals versuchen»', async () => {
  const t = artefakt(() => ({ exists: false, metadata: { fromCache: true }, data: () => undefined }));
  await warten();
  assert.match(t.text(), /^Plan nicht geladenDer Plan lässt sich gerade nicht laden\./);
  assert.equal(t.hauptknopf().textContent, 'Nochmals versuchen Plan laden');
  assert.match(t.tag('2026-12-31').textContent, /Donnerstag, heute, Plan nicht geladen$/);
  assert.ok(!t.tag('2026-12-31').textContent.includes('–'));
});

test('Artefakt: unlesbarer Plan → «Plan fehlerhaft», auch ohne Liste der Einheiten', async () => {
  for (const daten of ['kaputt', { schema: 1, einheiten: 'keine Liste' }]) {
    const t = artefakt(() => schnappschuss(daten));
    await warten();
    assert.equal(t.text(), 'Plan fehlerhaftDer Plan dieser Woche lässt sich nicht lesen.Frag Claude im Chat danach.', JSON.stringify(daten));
  }
});

test('Artefakt: Fehler beim Anzeigen lässt die Seite nicht leer, sondern zeigt «Plan fehlerhaft»', async (k) => {
  const meldungen = k.mock.method(console, 'error', () => {});
  const boese = { schema: 1, get einheiten() { throw new Error('erfundener Anzeigefehler'); } };
  const t = artefakt(() => schnappschuss(boese));
  await warten();
  assert.match(t.text(), /^Plan fehlerhaft/);
  assert.equal(meldungen.mock.callCount(), 1);
});

test('Artefakt: Ladefehler bei jedem Tag; «Nochmals versuchen» führt den Fokus, bis der Plan da ist', async () => {
  let versuche = 0;
  const t = artefakt(() => {
    versuche += 1;
    if (versuche <= 2) throw new Error('erfundener Fehler');
    return schnappschuss(erfundenerPlan('2026-12-31'));
  });
  await warten();
  assert.match(t.text(), /^Plan nicht geladen/);
  t.tag('2027-01-02').click();
  assert.match(t.text(), /^Plan nicht geladen/, 'auch bei einem anderen Tag');
  assert.equal(t.tag('2027-01-02').getAttribute('aria-pressed'), 'true');

  t.hauptknopf().click();
  assert.equal(t.text(), 'Plan wird geladen');
  assert.equal(t.dokument.activeElement, t.training().children[0], 'Fokus auf «Plan wird geladen»');
  assert.equal(t.training().children[0].getAttribute('tabindex'), '-1');
  await warten();
  assert.equal(t.dokument.activeElement, t.hauptknopf(), 'erneuter Fehler: Fokus auf «Nochmals versuchen»');

  t.hauptknopf().click();
  await warten();
  assert.match(t.text(), /^SamstagRuhetag/, 'der gewählte Tag bleibt');
  assert.equal(t.dokument.activeElement, t.training().children[0], 'Plan da: Fokus auf die Tag-Zeile, auch am Ruhetag');
});

test('Artefakt: keine Antwort in 10 Sekunden → Ladefehler, die späte Antwort zeigt den Plan', async () => {
  let antworten;
  const spaet = new Promise((fertig) => { antworten = fertig; });
  const t = artefakt(() => spaet);
  await warten();
  t.vorspulen(WARTEZEIT_MS);
  assert.match(t.text(), /^Plan nicht geladen/);
  antworten(schnappschuss(erfundenerPlan('2026-12-31')));
  await warten();
  assert.match(t.text(), /^Heute/);
});

test('Kriterium 1: am Sonntag über den Jahreswechsel gilt der Plan der Woche mit ihrem Montag', async () => {
  const t = artefakt((s) => schnappschuss(erfundenerPlan(s.slice(5))), { start: new Date(2027, 0, 3, 8, 0) });
  await warten();
  assert.deepEqual(t.gelesen, ['plan/2026-12-28']);
  assert.equal(t.tag('2027-01-03').getAttribute('aria-current'), 'date');
  assert.match(t.text(), /^Heute/);
});

test('Lokal: Testdaten mit Karten und Hinweis', () => {
  const dokument = dokumentErstellen(kennungenAus(geruest));
  appStarten({ dokument, fenster: { candoTestfall: 'ohne-tagesform' }, jetzt: () => new Date(2026, 11, 31, 9, 0) });
  assert.equal(dokument.documentElement.dataset.umgebung, 'lokal');
  assert.equal(dokument.getElementById('karten-bereich').hidden, false);
  assert.equal(dokument.getElementById('hinweis').hidden, false);
  assert.match(dokument.getElementById('empfehlung-satz').textContent, /sobald Schlaf- und Erholungsdaten da sind/);
  assert.equal(dokument.getElementById('datum').textContent, 'Donnerstag, 31. Dezember');
});
