// Tests für den Start der App (Spec 004, Abschnitte 1 und 2) und das Zurückkehren auf die Seite
// mit der DOM-Nachbildung. claude.use("db") und die Uhr sind nachgebaut. Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { appStarten } from '../src/app.js';
import { GESPERRT_FEHLER, GESPERRT_LADEN, GESPERRT_ZU_NEU } from '../src/formular.js';
import { LIVE_DATEN_SATZ } from '../src/kopf.js';
import { AUFFRISCHEN_NACH_MS, WARTEZEIT_MS } from '../src/planspeicher.js';
import { SPEICHERN_WARTEZEIT_MS } from '../src/rueckmeldungspeicher.js';
import { garminNachbauErstellen, testdatenErstellen } from '../src/testdaten.js';
import { diktatNachbauen } from './hilfen/diktat-nachbau.js';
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
 * «rueckmeldungen()» liefert, was die Abfrage der Rückmeldungen gibt (oder wirft). Ohne sie gibt es
 * keine Abfrage, und das Laden der Rückmeldungen scheitert still. Abfragen stehen in «abgefragt».
 * «schreiben(schluessel, dokument)» ist, was set() tut (ein Versprechen). Jedes set steht in «geschrieben».
 * «diktat» ist, was claude.use("dictation") liefert (sonst null). Jeder Name von use() steht in «genutzt».
 * Spec 008: «mcp» und «sample» sind, was claude.use("mcp") und claude.use("sample") liefern,
 * «aktualisieren(schluessel, felder)» ist, was update() tut (ohne Angabe gibt es kein update).
 * Die Uhr läuft nur mit «vorspulen».
 */
function artefakt(antwort, {
  start = new Date(2026, 11, 31, 9, 0), speicher, rueckmeldungen, schreiben = async () => {}, diktat = null,
  auswertungen = () => ({ docs: [], metadata: { fromCache: false } }), suche = '', mcp, aktualisieren, sample,
  tagesformAntwort = () => ({ exists: false, metadata: { fromCache: false }, data: () => undefined }),
} = {}) {
  const genutzt = [];
  let zeit = start.getTime();
  let nummer = 0;
  const uhren = new Map();
  const gelesen = [];
  const abgefragt = [];
  const geschrieben = [];
  // Spec 007: Abfragen auf «auswertung» stehen getrennt in «ausgewertet». Ohne Angabe gibt es keine.
  const ausgewertet = [];
  // Spec 009: Lesen von «tagesform/…» und «woche/…» steht getrennt in «tagesformGelesen».
  // Ohne Angabe gibt es dort sicher kein Dokument.
  const tagesformGelesen = [];
  const tagesformTeil = (schluessel) => schluessel.startsWith('tagesform/') || schluessel.startsWith('woche/');
  const db = {
    doc: (schluessel) => ({
      get: async () => {
        if (tagesformTeil(schluessel)) {
          tagesformGelesen.push(schluessel);
          return tagesformAntwort(schluessel);
        }
        gelesen.push(schluessel);
        return antwort(schluessel);
      },
      set: (dokument) => { geschrieben.push({ schluessel, dokument }); return schreiben(schluessel, dokument); },
      ...(aktualisieren ? { update: (felder) => aktualisieren(schluessel, felder) } : {}),
    }),
  };
  db.collection = (pfad) => {
    if (pfad === 'auswertung') {
      const abfrage = {
        where: (feld, op, wert) => { ausgewertet.push(`${pfad} ${feld} ${op} ${wert}`); return abfrage; },
        get: async () => auswertungen(),
      };
      return abfrage;
    }
    // Ohne «rueckmeldungen» scheitert das Lesen der Rückmeldungen wie bisher
    if (!rueckmeldungen) throw new Error('keine Rückmeldungen im Nachbau');
    const abfrage = {
      where: (feld, op, wert) => { abgefragt.push(`${pfad} ${feld} ${op} ${wert}`); return abfrage; },
      get: async () => rueckmeldungen(),
    };
    return abfrage;
  };
  const fenster = {
    location: { search: suche },
    claude: {
      use: async (name) => {
        genutzt.push(name);
        if (name === 'dictation') return diktat;
        // Spec 008: ohne Angabe gibt es kein callTool, das Holen gilt dann als nicht verbunden
        if (name === 'mcp' && mcp !== undefined) return mcp;
        if (name === 'sample' && sample !== undefined) return sample;
        return speicher === undefined ? db : speicher;
      },
    },
    setTimeout: (f, ms) => { nummer += 1; uhren.set(nummer, { f, bis: zeit + ms }); return nummer; },
    clearTimeout: (id) => { uhren.delete(id); },
  };
  const dokument = dokumentErstellen(kennungenAus(geruest));
  appStarten({ dokument, fenster, jetzt: () => new Date(zeit) });
  const t = {
    dokument,
    genutzt,
    gelesen,
    abgefragt,
    ausgewertet,
    tagesformGelesen,
    geschrieben,
    training: () => dokument.getElementById('training'),
    text: () => dokument.getElementById('training').textContent,
    hauptknopf: () => dokument.getElementById('training').finden((e) => e.classList.contains('hauptknopf'))[0],
    /** Erster Knopf «Feedback geben» oder «Feedback ändern» im Training. */
    feedbackKnopf: () => dokument.getElementById('training').finden((e) => e.classList.contains('feedback-knopf'))[0],
    /** Grund unter dem gesperrten Knopf, oder null. */
    feedbackGrund: () => dokument.getElementById('training').finden((e) => e.classList.contains('feedback-grund'))[0]?.textContent ?? null,
    tag: (iso) => dokument.getElementById('woche').children.find((k) => k.getAttribute('data-datum') === iso),
    vorspulen(ms) {
      zeit += ms;
      for (const [id, uhr] of [...uhren]) if (uhr.bis <= zeit) { uhren.delete(id); uhr.f(); }
    },
    /** Uhr auf einen festen Zeitpunkt, ohne Zeitgeber auszulösen (die Seite war versteckt). */
    zeitSetzen(datum) {
      zeit = datum.getTime();
      uhren.clear();
    },
    verstecken() {
      dokument.visibilityState = 'hidden';
      dokument.ausloesen('visibilitychange');
    },
    zurueckkehren() {
      dokument.visibilityState = 'visible';
      dokument.ausloesen('visibilitychange');
    },
  };
  return t;
}

const MINUTE = 60 * 1000;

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

test('Artefakt: Fehler beim Anzeigen schreibt nur den Satz in die Konsole, nie das Fehlerobjekt', async (k) => {
  const meldungen = k.mock.method(console, 'error', () => {});
  // Der erfundene Inhalt steht in der Fehlermeldung, wie es bei einem echten Plan passieren könnte
  const boese = { schema: 1, get einheiten() { throw new Error('erfundener Inhalt: Kniebeugen 80 kg'); } };
  const t = artefakt(() => schnappschuss(boese));
  await warten();
  assert.match(t.text(), /^Plan fehlerhaft/);
  assert.deepEqual(meldungen.mock.calls.map((aufruf) => aufruf.arguments), [['CanDo: Plan lässt sich nicht anzeigen']]);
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

test('Zurückkehren nach über 5 Minuten: neuer Plan ersetzt den alten still, Tag, Schritte und Fokus bleiben', async () => {
  const neu = erfundenerPlan('2026-12-31');
  neu.einheiten.find((e) => e.id === 'erfunden-mobilitaet').titel = 'Erfundene neue Mobilität';
  let aktuell = erfundenerPlan('2026-12-31');
  const t = artefakt(() => schnappschuss(aktuell));
  await warten();
  t.tag('2026-12-30').click();
  t.hauptknopf().click();
  t.hauptknopf().focus();
  const alterKnopf = t.hauptknopf();

  t.vorspulen(AUFFRISCHEN_NACH_MS - MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(t.gelesen.length, 1, 'nach 4 Minuten wird nicht neu geladen');

  t.vorspulen(2 * MINUTE);
  aktuell = neu;
  t.zurueckkehren();
  assert.doesNotMatch(t.text(), /Plan wird geladen/, 'der alte Plan bleibt stehen, nichts blinkt');
  await warten();
  assert.equal(t.gelesen.length, 2);
  assert.match(t.text(), /Erfundene neue Mobilität/);
  assert.equal(t.tag('2026-12-30').getAttribute('aria-pressed'), 'true', 'der gewählte Tag bleibt');
  assert.equal(t.hauptknopf().getAttribute('aria-expanded'), 'true', 'offene Schritte bleiben offen');
  assert.notEqual(t.hauptknopf(), alterKnopf);
  assert.equal(t.dokument.activeElement, t.hauptknopf(), 'der neue Hauptknopf hat den Fokus');
});

test('Zurückkehren: gleicher Inhalt baut nichts neu, ein Fehler lässt den alten Plan stehen', async () => {
  let fehler = false;
  const t = artefakt(() => {
    if (fehler) throw new Error('erfundener Fehler');
    return schnappschuss(erfundenerPlan('2026-12-31'));
  });
  await warten();
  const vorher = t.training().children[0];
  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(t.gelesen.length, 2);
  assert.equal(t.training().children[0], vorher, 'gleicher Inhalt: nichts neu gebaut');

  fehler = true;
  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(t.gelesen.length, 3);
  assert.equal(t.training().children[0], vorher, 'Fehler: der alte Plan bleibt');
  assert.match(t.text(), /^Heute/);
});

test('Zurückkehren: Ausweichtraining gibt es nicht mehr → die Wahl fällt weg, Fokus auf die erste Zeile', async () => {
  const neu = erfundenerPlan('2026-12-30');
  delete neu.einheiten.find((e) => e.id === 'erfunden-kurs').ausweich;
  let aktuell = erfundenerPlan('2026-12-30');
  const t = artefakt(() => schnappschuss(aktuell), { start: new Date(2026, 11, 30, 9, 0) });
  await warten();
  const ausweich = () => t.training().finden((e) => e.classList.contains('ausweich-knopf'))[0];
  ausweich().click();
  assert.match(t.text(), /Statt HYROX-Kurs/);
  assert.equal(t.dokument.activeElement, ausweich());

  aktuell = neu;
  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.doesNotMatch(t.text(), /Statt HYROX-Kurs|Zurück zum Kurs|Kurs fällt aus/);
  assert.match(t.text(), /HYROX-Kurs/);
  assert.equal(t.dokument.activeElement, t.training().children[0]);
});

test('Versteckte Seite: nichts wird geprüft oder geladen, auch nach Mitternacht', async () => {
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')));
  await warten();
  t.zeitSetzen(new Date(2027, 0, 4, 6, 0));
  t.verstecken();
  await warten();
  assert.equal(t.gelesen.length, 1);
  assert.equal(t.dokument.getElementById('datum').textContent, 'Donnerstag, 31. Dezember');
});

test('Kriterium 1: nach Mitternacht derselbe Plan, am Montag die neue Woche, über den Jahreswechsel', async () => {
  const t = artefakt((s) => schnappschuss(erfundenerPlan(s.slice(5))), { start: new Date(2026, 11, 31, 23, 50) });
  await warten();
  assert.deepEqual(t.gelesen, ['plan/2026-12-28']);

  // Freitag, 1. Januar: dieselbe Woche, der Plan bleibt stehen
  t.zeitSetzen(new Date(2027, 0, 1, 7, 0));
  t.zurueckkehren();
  assert.equal(t.dokument.getElementById('datum').textContent, 'Freitag, 1. Januar');
  assert.equal(t.tag('2027-01-01').getAttribute('aria-current'), 'date');
  assert.equal(t.tag('2026-12-31').getAttribute('aria-current'), null);
  assert.equal(t.tag('2027-01-01').getAttribute('aria-pressed'), 'true');
  assert.match(t.text(), /^Heute/, 'kein «Plan wird geladen»');
  await warten();
  assert.equal(t.gelesen.length, 2, 'über 5 Minuten: still neu geladen, aber dieselbe Woche');
  assert.deepEqual([...new Set(t.gelesen)], ['plan/2026-12-28']);

  // Sonntag, 3. Januar: noch immer dieselbe Woche
  t.zeitSetzen(new Date(2027, 0, 3, 8, 0));
  t.zurueckkehren();
  await warten();
  assert.deepEqual([...new Set(t.gelesen)], ['plan/2026-12-28']);

  // Montag, 4. Januar: neue Woche, sofort «Plan wird geladen», nie der alte Plan
  t.zeitSetzen(new Date(2027, 0, 4, 6, 0));
  t.zurueckkehren();
  assert.equal(t.text(), 'Plan wird geladen');
  assert.match(t.tag('2027-01-04').textContent, /Montag, heute, Plan wird geladen$/);
  await warten();
  assert.equal(t.gelesen.at(-1), 'plan/2027-01-04');
  assert.match(t.text(), /^Heute/);
});

test('Neuer Tag nach einem Ladefehler in derselben Woche: die App versucht es von selbst noch einmal', async () => {
  let versuche = 0;
  const t = artefakt(() => {
    versuche += 1;
    if (versuche === 1) throw new Error('erfundener Fehler');
    return schnappschuss(erfundenerPlan('2026-12-31'));
  });
  await warten();
  assert.match(t.text(), /^Plan nicht geladen/);
  t.zeitSetzen(new Date(2027, 0, 1, 7, 0));
  t.zurueckkehren();
  await warten();
  assert.equal(versuche, 2);
  assert.match(t.text(), /^Heute/);
});

test('Wochenwechsel mit Fokus auf einem Tag: der Fokus springt erst mit dem Plan, genau einmal', async () => {
  const t = artefakt((s) => schnappschuss(erfundenerPlan(s.slice(5))), { start: new Date(2027, 0, 3, 20, 0) });
  await warten();
  t.tag('2027-01-02').focus();
  const vorher = t.dokument.activeElement;

  t.zeitSetzen(new Date(2027, 0, 4, 6, 0));
  t.zurueckkehren();
  assert.equal(t.text(), 'Plan wird geladen');
  assert.equal(t.dokument.activeElement, vorher, 'während «Plan wird geladen» wird der Fokus nicht verschoben');
  assert.equal(t.training().children[0].getAttribute('tabindex'), null);

  await warten();
  assert.match(t.text(), /^Heute/);
  const erste = t.training().children[0];
  assert.equal(t.dokument.activeElement, erste, 'mit dem Plan: Fokus auf die erste Zeile');

  // Eine weitere stille Antwort mit neuem Inhalt verschiebt den Fokus nicht noch einmal.
  t.tag('2027-01-05').focus();
  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(t.dokument.activeElement, t.tag('2027-01-05'));
});

test('Wochenwechsel mit Fokus auf einem Tag: kommt keine Antwort, landet der Fokus einmal auf «Nochmals versuchen»', async () => {
  let haengen = false;
  const t = artefakt((s) => (haengen ? new Promise(() => {}) : schnappschuss(erfundenerPlan(s.slice(5)))), {
    start: new Date(2027, 0, 3, 20, 0),
  });
  await warten();
  t.tag('2027-01-03').focus();
  haengen = true;
  t.zeitSetzen(new Date(2027, 0, 4, 6, 0));
  t.zurueckkehren();
  await warten();
  assert.equal(t.text(), 'Plan wird geladen');
  t.vorspulen(WARTEZEIT_MS);
  assert.match(t.text(), /^Plan nicht geladen/);
  assert.equal(t.dokument.activeElement, t.hauptknopf(), 'Fokus auf «Nochmals versuchen»');
});

test('Erstes Laden mit Fokus auf einem Tag: der Fokus bleibt auf dem Knopf desselben Datums', async () => {
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')));
  t.tag('2026-12-30').focus();
  const alt = t.tag('2026-12-30');
  await warten();
  assert.notEqual(t.tag('2026-12-30'), alt, 'die Woche ist neu gebaut');
  assert.equal(t.dokument.activeElement, t.tag('2026-12-30'));
});

test('Fokus auf «Warum?»: stilles Neuladen behält ihn, am neuen Tag sind die Schritte zu → erste Zeile', async () => {
  const neu = erfundenerPlan('2027-01-01');
  neu.stand = '2027-01-01';
  let aktuell = erfundenerPlan('2027-01-01');
  const t = artefakt(() => schnappschuss(aktuell), { start: new Date(2027, 0, 1, 7, 0) });
  await warten();
  t.hauptknopf().click();
  const warum = () => t.training().finden((e) => e.classList.contains('warum-knopf'))[0];
  assert.ok(warum(), 'die erfundenen Intervalle am Freitag haben «Warum?»');
  warum().focus();

  aktuell = neu;
  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(t.dokument.activeElement, warum(), 'anderer Inhalt, Schritte offen: Fokus wieder auf «Warum?»');

  t.zeitSetzen(new Date(2027, 0, 2, 7, 0));
  t.zurueckkehren();
  assert.equal(t.dokument.activeElement, t.training().children[0]);
});

test('Lokal: nach Mitternacht neuer Tag, Kopf und Karten mit dem neuen Datum', () => {
  const dokument = dokumentErstellen(kennungenAus(geruest));
  let zeit = new Date(2026, 11, 31, 23, 50);
  appStarten({ dokument, fenster: {}, jetzt: () => zeit });
  const schlaf = () => dokument.getElementById('karten').finden((e) => e.getAttribute('data-karte') === 'schlaf')[0];
  const stand = () => schlaf().finden((e) => e.classList.contains('karte-stand'))[0].textContent;
  const vorher = schlaf();
  assert.equal(stand(), 'Stand: heute');

  zeit = new Date(2027, 0, 1, 7, 0);
  dokument.ausloesen('visibilitychange');
  assert.equal(dokument.getElementById('datum').textContent, 'Freitag, 1. Januar');
  const woche = dokument.getElementById('woche').children;
  assert.equal(woche.find((k) => k.getAttribute('aria-current') === 'date').getAttribute('data-datum'), '2027-01-01');
  // Die erfundenen Werte tragen das Datum des neuen Tags, darum stimmt «Stand: heute» wieder.
  assert.notEqual(schlaf(), vorher, 'Karten mit dem neuen Datum neu gebaut');
  assert.equal(stand(), 'Stand: heute');
  assert.equal(dokument.getElementById('karten-bereich').hidden, false);
  assert.equal(dokument.getElementById('hinweis').hidden, false);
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

test('Spec 006: Rückmeldungen laden beim Start und still beim Zurückkehren, die Seite bleibt gleich', async () => {
  const leer = { docs: [], metadata: { fromCache: false } };
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: () => leer });
  await warten();
  assert.deepEqual(t.abgefragt, ['rueckmeldung datum >= 2026-11-01']);
  const vorher = t.dokument.body.textContent;

  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(t.abgefragt.length, 2, 'zusammen mit dem Plan still neu geladen');
  assert.equal(t.gelesen.length, 2);
  assert.equal(t.dokument.body.textContent, vorher);
});

test('Spec 006: scheitert das erste Laden der Rückmeldungen, lädt das Zurückkehren sofort nochmals', async () => {
  let versuch = 0;
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
    rueckmeldungen: () => {
      versuch += 1;
      if (versuch === 1) throw new Error('erfundener Fehler');
      return { docs: [], metadata: { fromCache: false } };
    },
  });
  await warten();
  // Ab 6-4c sichtbar: nach dem Fehler gesperrt mit Grund, nach der Antwort frei
  assert.equal(t.feedbackKnopf().getAttribute('aria-disabled'), 'true');
  assert.equal(t.feedbackGrund(), GESPERRT_FEHLER);
  const vorher = t.dokument.body.textContent;
  t.zurueckkehren();
  await warten();
  assert.equal(t.abgefragt.length, 2, 'ohne Antwort wird beim Zurückkehren nochmals geladen');
  assert.equal(t.gelesen.length, 1, 'der Plan wird deswegen nicht neu geladen');
  assert.equal(t.feedbackKnopf().getAttribute('aria-disabled'), null, 'nach der Antwort frei');
  assert.equal(t.feedbackGrund(), null);
  const nachher = t.dokument.body.textContent;
  assert.equal(nachher, vorher.replace(GESPERRT_FEHLER, ''), 'sonst bleibt die Seite gleich');
  t.zurueckkehren();
  await warten();
  assert.equal(t.abgefragt.length, 2, 'mit Antwort erst wieder nach 5 Minuten');
  assert.equal(t.dokument.body.textContent, nachher);
});

test('Spec 006: am neuen Tag gelten die Rückmeldungen ab dem neuen Tag', async () => {
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: () => ({ docs: [], metadata: { fromCache: false } }) });
  await warten();
  t.zeitSetzen(new Date(2027, 0, 1, 7, 0));
  t.zurueckkehren();
  await warten();
  assert.deepEqual(t.abgefragt, ['rueckmeldung datum >= 2026-11-01', 'rueckmeldung datum >= 2026-11-02']);
});

// Spec 006, Teil 6-4c: Speichern im Artefakt. Alle Rückmeldungen sind erfunden.
const LEER = () => ({ docs: [], metadata: { fromCache: false } });
const HEUTE_SCHLUESSEL = 'rueckmeldung/2026-12-31_erfunden-locker';
const imTraining = (t, klasse) => t.training().finden((e) => e.classList.contains(klasse));
const knopfMitText = (t, text) => t.training().finden((e) => e.tagName === 'BUTTON' && e.textContent === text)[0];
const formularHauptknopf = (t) => imTraining(t, 'formular')[0]?.finden((e) => e.classList.contains('hauptknopf'))[0];
const warnungText = (t) => {
  const warnung = imTraining(t, 'speicher-warnung')[0];
  return warnung && !warnung.hidden ? warnung.textContent : null;
};
const statusText = (t) => imTraining(t, 'speicher-status')[0]?.textContent ?? null;

/** Formular von heute öffnen, Anstrengung 7 und eine erfundene Notiz eintragen. */
function ausfuellen(t, notizText = 'Erfundene Notiz') {
  t.feedbackKnopf().click();
  imTraining(t, 'skala-wert')[6].click();
  const notiz = imTraining(t, 'notiz')[0];
  notiz.value = notizText;
  notiz.ausloesen('input');
  return notiz;
}

/** Antwort auf set, die erst auf Befehl kommt. */
function gesteuert() {
  const offen = [];
  return {
    schreiben: () => new Promise((ja, nein) => { offen.push({ ja, nein }); }),
    gelingt: () => offen.shift().ja(),
    scheitert: () => offen.shift().nein(new Error('erfundener Fehler')),
  };
}

test('Spec 006, 6-4c: gesperrt, solange die Rückmeldungen laden; Tippen öffnet nichts, mit der Tastatur erreichbar', async () => {
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: () => new Promise(() => {}) });
  await warten();
  const knopf = t.feedbackKnopf();
  assert.equal(knopf.tagName, 'BUTTON', 'ein Knopf, darum mit der Tastatur erreichbar');
  assert.equal(knopf.getAttribute('aria-disabled'), 'true');
  assert.ok(knopf.classList.contains('feedback-knopf--gesperrt'));
  assert.equal(t.feedbackGrund(), GESPERRT_LADEN);
  const grund = imTraining(t, 'feedback-grund')[0];
  assert.equal(knopf.getAttribute('aria-describedby'), grund.id, 'der Grund hängt am Knopf');
  knopf.click();
  assert.equal(imTraining(t, 'formular').length, 0, 'Tippen öffnet nichts');
});

test('Spec 006, 6-4c: höheres schema sperrt «Feedback ändern» ohne «Erledigt»', async () => {
  const neuer = Object.freeze({ schema: 2, datum: '2026-12-31', einheitId: 'erfunden-locker', anstrengung: 7 });
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
    rueckmeldungen: () => ({ docs: [{ id: '2026-12-31_erfunden-locker', exists: true, data: () => neuer }], metadata: { fromCache: false } }),
  });
  await warten();
  assert.equal(t.feedbackKnopf().textContent, 'Feedback ändern');
  assert.equal(t.feedbackKnopf().getAttribute('aria-disabled'), 'true');
  assert.equal(t.feedbackGrund(), GESPERRT_ZU_NEU);
  assert.equal(imTraining(t, 'einheit-feedback').length, 0);
  assert.doesNotMatch(t.text(), /Erledigt/);
});

test('Spec 006, 6-4c: speichern mit «Wird gespeichert», ein set, dann zu mit «Erledigt» und Fokus auf «Feedback ändern»', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  formularHauptknopf(t).click(); // doppeltes Tippen
  await warten();
  assert.equal(imTraining(t, 'formular').length, 1, 'offen, bis die Antwort da ist');
  assert.equal(formularHauptknopf(t).textContent, 'Wird gespeichert');
  assert.equal(statusText(t), 'Wird gespeichert', 'auch für Vorlesegeräte angesagt');
  assert.equal(warnungText(t), null);
  antwort.gelingt();
  await warten();
  assert.equal(t.geschrieben.length, 1, 'doppeltes Tippen speichert einmal');
  assert.equal(t.geschrieben[0].schluessel, HEUTE_SCHLUESSEL);
  assert.equal(t.geschrieben[0].dokument.anstrengung, 7);
  assert.equal(imTraining(t, 'formular').length, 0);
  assert.equal(imTraining(t, 'einheit-feedback')[0].textContent, 'Anstrengung 7 von 10');
  assert.equal(t.dokument.activeElement, t.feedbackKnopf());
  assert.equal(t.feedbackKnopf().textContent, 'Feedback ändern');
});

/** Sammelt unbehandelte Ablehnungen (Promise), solange der Test läuft. */
function ablehnungenSammeln(k) {
  const liste = [];
  const fangen = (grund) => liste.push(grund);
  process.on('unhandledRejection', fangen);
  k.after(() => process.off('unhandledRejection', fangen));
  return liste;
}

/** Lässt das Training ab jetzt beim Bauen werfen, mit erfundenem Inhalt in der Meldung. */
function bauenWirft(t, wieOft = Infinity) {
  const bereich = t.training();
  const echt = bereich.replaceChildren.bind(bereich);
  let rest = wieOft;
  bereich.replaceChildren = (...teile) => {
    if (rest <= 0) return echt(...teile);
    rest -= 1;
    throw new Error('erfundener Inhalt: Notiz Knie');
  };
}

test('Konsole: Fehler beim Anzeigen der Rückmeldungen → nur der Satz, das Training steht, Knopf gesperrt', async (k) => {
  const meldungen = k.mock.method(console, 'error', () => {});
  let antworten;
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
    rueckmeldungen: () => new Promise((fertig) => { antworten = fertig; }),
  });
  await warten();
  bauenWirft(t, 1);
  antworten({ docs: [], metadata: { fromCache: false } });
  await warten();
  assert.deepEqual(meldungen.mock.calls.map((aufruf) => aufruf.arguments), [['CanDo: Feedback lässt sich nicht anzeigen']]);
  assert.match(t.text(), /^Heute/);
  assert.equal(t.feedbackGrund(), GESPERRT_FEHLER);
});

test('Konsole: scheitert auch der Rückfall, geht kein Fehler nach aussen, nur die Sätze stehen in der Konsole', async (k) => {
  const meldungen = k.mock.method(console, 'error', () => {});
  const ablehnungen = ablehnungenSammeln(k);
  let antworten;
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
    rueckmeldungen: () => new Promise((fertig) => { antworten = fertig; }),
  });
  bauenWirft(t);
  await warten(); // Plan: Bau und «Plan fehlerhaft» werfen beide
  antworten({ docs: [], metadata: { fromCache: false } });
  await warten(); // Rückmeldungen: Bau und «fehler» werfen beide
  // Spec 007: Die Auswertungen (leer) kommen vor den Rückmeldungen, auch dort werfen Bau und «fehler»
  assert.deepEqual(meldungen.mock.calls.map((aufruf) => aufruf.arguments), [
    ['CanDo: Plan lässt sich nicht anzeigen'], ['CanDo: Auswertung lässt sich nicht anzeigen'],
    ['CanDo: Feedback lässt sich nicht anzeigen'],
  ]);
  assert.deepEqual(ablehnungen, []);
});

test('Konsole: wirft die Seite bei einer Meldung des Speicherers → nur der Satz, und weiteres Speichern geht hinaus', async (k) => {
  const meldungen = k.mock.method(console, 'error', () => {});
  const ablehnungen = ablehnungenSammeln(k);
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER });
  await warten();
  ausfuellen(t);
  bauenWirft(t, 1); // der Neubau nach «gespeichert» wirft
  formularHauptknopf(t).click();
  await warten();
  assert.deepEqual(meldungen.mock.calls.map((aufruf) => aufruf.arguments), [['CanDo: Feedback lässt sich nicht anzeigen']]);
  assert.deepEqual(ablehnungen, []);
  // Der Speicherer hängt nicht: Ein weiteres Speichern (das Formular steht noch da) geht gleich hinaus
  formularHauptknopf(t).click();
  await warten();
  assert.equal(t.geschrieben.length, 2);
});

test('Spec 006, 6-4c: Fehler → Warnung über dem Hauptknopf, «Nochmals speichern», Eingaben bleiben', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  const notiz = ausfuellen(t);
  formularHauptknopf(t).click();
  await warten();
  antwort.scheitert();
  await warten();
  assert.equal(warnungText(t), 'Nicht gespeichert. Prüfe die Verbindung.');
  const warnung = imTraining(t, 'speicher-warnung')[0];
  assert.equal(warnung.getAttribute('role'), 'status');
  const knopf = formularHauptknopf(t);
  assert.equal(knopf.textContent, 'Nochmals speichern');
  assert.match(knopf.getAttribute('aria-describedby'), new RegExp(warnung.id));
  // Die Warnung steht direkt vor der Statuszeile und dem Hauptknopf, danach die (versteckte) Nachfrage
  const kinder = imTraining(t, 'formular')[0].children;
  assert.deepEqual(kinder.slice(-5).map((k) => k.className.split(' ').at(-1)),
    ['speicher-warnung', 'speicher-status', 'hauptknopf', 'formular-abbrechen', 'nachfrage']);
  assert.equal(kinder.at(-1).hidden, true);
  assert.equal(notiz.value, 'Erfundene Notiz');
  assert.equal(imTraining(t, 'skala-wert')[6].getAttribute('aria-pressed'), 'true');

  knopf.click();
  await warten();
  assert.equal(warnungText(t), null, 'beim neuen Versuch ist die Warnung weg');
  assert.equal(formularHauptknopf(t).textContent, 'Wird gespeichert');
  antwort.gelingt();
  await warten();
  assert.equal(t.geschrieben.length, 2);
  assert.equal(imTraining(t, 'formular').length, 0);
});

test('Spec 006, 6-4c: 10 Sekunden ohne Antwort → Warnung; späte Antwort ohne Änderung klappt zu', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  await warten();
  t.vorspulen(SPEICHERN_WARTEZEIT_MS - 1);
  assert.equal(warnungText(t), null);
  t.vorspulen(1);
  assert.equal(warnungText(t), 'Nicht gespeichert. Prüfe die Verbindung.');
  assert.equal(formularHauptknopf(t).textContent, 'Nochmals speichern');
  antwort.gelingt();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 0, 'gilt als gespeichert');
  assert.equal(imTraining(t, 'einheit-feedback')[0].textContent, 'Anstrengung 7 von 10');
});

test('Spec 006, 6-4c: späte Antwort nach einer Änderung lässt das Formular offen mit «Der frühere Stand ist gespeichert.»', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  const notiz = ausfuellen(t);
  formularHauptknopf(t).click();
  await warten();
  t.vorspulen(SPEICHERN_WARTEZEIT_MS);
  notiz.value = 'Erfundene Notiz, geändert';
  notiz.ausloesen('input');
  antwort.gelingt();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 1, 'bleibt offen');
  assert.equal(statusText(t), 'Der frühere Stand ist gespeichert.');
  assert.equal(warnungText(t), null);
  assert.equal(formularHauptknopf(t).textContent, 'Feedback speichern');
  assert.equal(imTraining(t, 'notiz')[0].value, 'Erfundene Notiz, geändert');
  assert.equal(t.text().includes('Erledigt'), true, 'der frühere Stand zählt schon als erledigt');
});

test('Spec 006, 6-4c: stilles Neuladen bei offenem Formular und laufendem Speichern lässt Karte und Eingaben stehen', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss({ ...erfundenerPlan('2026-12-31'), stand: 'erfunden neu' }), {
    rueckmeldungen: LEER, schreiben: antwort.schreiben,
  });
  await warten();
  const notiz = ausfuellen(t);
  const karte = imTraining(t, 'formular')[0];
  formularHauptknopf(t).click();
  await warten();
  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(imTraining(t, 'formular')[0], karte, 'dieselbe Karte');
  assert.equal(notiz.value, 'Erfundene Notiz');
  assert.equal(warnungText(t), 'Nicht gespeichert. Prüfe die Verbindung.', 'die Uhr ist inzwischen abgelaufen');
  antwort.gelingt();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 0);
});

test('Spec 006, 6-4c: eine ältere Antwort des Laders deckt ein gerade gespeichertes Feedback nicht zu', async () => {
  let antworten = 0;
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
    rueckmeldungen: () => { antworten += 1; return LEER(); },
  });
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  await warten();
  assert.equal(t.feedbackKnopf().textContent, 'Feedback ändern');
  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(antworten, 2, 'still neu geladen, die Antwort kennt das neue Feedback noch nicht');
  assert.equal(t.feedbackKnopf().textContent, 'Feedback ändern');
  assert.equal(imTraining(t, 'einheit-feedback')[0].textContent, 'Anstrengung 7 von 10');
});

test('Spec 006, 6-4c: Meldungen einer anderen Einheit ändern das offene Formular nicht; abgebrochen kommt «gespeichert» still in den Stand', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  await warten();
  knopfMitText(t, 'Abbrechen').click();
  knopfMitText(t, 'Verwerfen').click(); // 6-5b: Speichern läuft, darum zuerst die Frage
  // Montag öffnen, während der Versuch von heute noch läuft
  t.tag('2026-12-28').click();
  t.feedbackKnopf().click();
  t.vorspulen(SPEICHERN_WARTEZEIT_MS);
  assert.equal(warnungText(t), null, 'der Fehler von heute gehört nicht zum Montag');
  assert.equal(formularHauptknopf(t).textContent, 'Feedback speichern');
  antwort.gelingt();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 1, 'das Formular vom Montag bleibt offen');
  t.tag('2026-12-31').click();
  assert.equal(t.feedbackKnopf().textContent, 'Feedback ändern', 'heute ist trotzdem gespeichert');
});

// Gewichts-Regel bei später Antwort (Fund von Can zu PR #38). Übung und Gewichte sind erfunden.
/** Erfundener Plan, heute Kraft mit «Erfundener Latzug»; kg ist das vorausgefüllte Gewicht oder null. */
function planMitLatzug(kg) {
  const plan = erfundenerPlan('2026-12-31');
  plan.einheiten = plan.einheiten.map((e) => (e.datum !== '2026-12-31' ? e : {
    ...e,
    art: 'kraft',
    schritte: [{
      text: 'Erfundener Latzug', uebung: 'latzug', runden: 3, wiederholungen: { von: 8, bis: 10 }, gewicht: { kg }, steigerung: 2.5,
    }],
  }));
  return plan;
}
const kgFeld = (t) => imTraining(t, 'kg-feld')[0];
const kgTippen = (t, text) => {
  kgFeld(t).value = text;
  kgFeld(t).ausloesen('input');
};

for (const fall of ['während des Speicherns', 'nach der Warnung']) {
  test(`Gewichts-Regel: 45 kg ohne Ergebnis ${fall} getippt, späte Antwort → offen mit «Der frühere Stand ist gespeichert.»`, async () => {
    const antwort = gesteuert();
    const t = artefakt(() => schnappschuss(planMitLatzug(null)), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
    await warten();
    t.feedbackKnopf().click();
    imTraining(t, 'skala-wert')[6].click();
    formularHauptknopf(t).click();
    await warten();
    if (fall === 'nach der Warnung') {
      t.vorspulen(SPEICHERN_WARTEZEIT_MS);
      assert.equal(warnungText(t), 'Nicht gespeichert. Prüfe die Verbindung.');
    }
    kgTippen(t, '45');
    antwort.gelingt();
    await warten();
    assert.equal(t.geschrieben.length, 1);
    assert.deepEqual(t.geschrieben[0].dokument.uebungen, [], 'gespeichert ist der Stand ohne Übung');
    assert.equal(imTraining(t, 'formular').length, 1, 'bleibt offen');
    assert.equal(statusText(t), 'Der frühere Stand ist gespeichert.');
    assert.equal(warnungText(t), null);
    assert.equal(kgFeld(t).value, '45', 'die 45 bleiben im Feld');
  });
}

test('Gewichts-Regel: unverändertes vorausgefülltes Gewicht ohne Ergebnis, späte Antwort → klappt zu', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(planMitLatzug(40)), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  t.feedbackKnopf().click();
  imTraining(t, 'skala-wert')[6].click();
  assert.equal(kgFeld(t).value, '40', 'vorausgefüllt aus dem Plan');
  formularHauptknopf(t).click();
  await warten();
  kgTippen(t, '40,0'); // dasselbe Gewicht, anders geschrieben
  antwort.gelingt();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 0, 'zugeklappt');
  assert.equal(t.feedbackKnopf().textContent, 'Feedback ändern');
});

// Spec 006, Teil 6-5a: Ein offenes Formular geht beim neuen Tag nie verloren. Alle Daten sind erfunden.
test('Spec 006, 6-5a: Formular offen, Zurückkehren in neuer Woche, Lader antwortet; nach «Abbrechen» steht der neue Plan', async () => {
  const wochenplaene = {
    'plan/2026-12-28': { schema: 1, einheiten: [{ id: 'erfunden-locker', datum: '2026-12-31', titel: 'Erfunden alte Woche', schritte: [{ text: 'Erfunden', dauerMin: 30 }] }] },
    'plan/2027-01-04': { schema: 1, einheiten: [{ id: 'erfunden-neu', datum: '2027-01-04', titel: 'Erfunden neue Woche', schritte: [{ text: 'Erfunden', dauerMin: 30 }] }] },
  };
  const t = artefakt((schluessel) => schnappschuss(wochenplaene[schluessel] ?? null), { rueckmeldungen: LEER });
  await warten();
  const notiz = ausfuellen(t);
  t.zeitSetzen(new Date(2027, 0, 4, 7, 0));
  t.zurueckkehren();
  await warten();
  assert.deepEqual(t.gelesen, ['plan/2026-12-28', 'plan/2027-01-04'], 'der Plan der neuen Woche ist geladen');
  assert.equal(imTraining(t, 'notiz')[0], notiz, 'das Formular bleibt');
  assert.equal(notiz.value, 'Erfundene Notiz');
  assert.match(t.text(), /Erfunden alte Woche/);

  knopfMitText(t, 'Abbrechen').click();
  assert.match(t.text(), /Eingaben verwerfen?/, '6-5b: mit Eingaben zuerst die Frage');
  assert.match(t.text(), /Erfunden alte Woche/, 'der neue Plan kommt erst nach «Verwerfen»');
  knopfMitText(t, 'Verwerfen').click();
  assert.equal(imTraining(t, 'formular').length, 0);
  assert.match(t.text(), /Erfunden neue Woche/);
  assert.doesNotMatch(t.text(), /Plan wird geladen/);
  assert.equal(t.tag('2027-01-04').getAttribute('aria-pressed'), 'true');
});

// Spec 006, Teil 6-5b1a: Jedes Formular hat eine eigene Kennung. Alle Eingaben sind erfunden.
test('6-5b1a: «Abbrechen» während des Speicherns, neu geöffnet: ein später Fehler des alten Versuchs ändert das neue Formular nicht', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  knopfMitText(t, 'Abbrechen').click();
  knopfMitText(t, 'Verwerfen').click(); // seit 6-5b1b fragt «Abbrechen» während des Speicherns
  t.feedbackKnopf().click();
  imTraining(t, 'skala-wert')[2].click();
  await warten();
  antwort.scheitert();
  await warten();
  assert.equal(warnungText(t), null, 'keine Warnung im neuen Formular');
  assert.equal(formularHauptknopf(t).textContent, 'Feedback speichern');
  assert.equal(imTraining(t, 'skala-wert')[2].getAttribute('aria-pressed'), 'true', 'Eingaben bleiben');
});

test('6-5b1a: späte Antwort des alten Versuchs kommt in den Stand, das neue Formular bleibt ohne «Der frühere Stand ist gespeichert.»', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  knopfMitText(t, 'Abbrechen').click();
  knopfMitText(t, 'Verwerfen').click();
  t.feedbackKnopf().click();
  imTraining(t, 'skala-wert')[2].click();
  await warten();
  antwort.gelingt();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 1, 'das neue Formular bleibt offen');
  assert.equal(statusText(t), '');
  assert.equal(imTraining(t, 'skala-wert')[2].getAttribute('aria-pressed'), 'true');
  knopfMitText(t, 'Abbrechen').click();
  knopfMitText(t, 'Verwerfen').click();
  assert.equal(t.feedbackKnopf().textContent, 'Feedback ändern', 'der alte Stand ist gespeichert');
});

test('6-5b1a: Meldungen des eigenen Formulars gelten weiter, auch mit Kennung', async () => {
  const antwort = gesteuert();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  assert.equal(formularHauptknopf(t).textContent, 'Wird gespeichert');
  await warten();
  antwort.scheitert();
  await warten();
  assert.equal(warnungText(t), 'Nicht gespeichert. Prüfe die Verbindung.');
});

// Spec 006, Teil 6-5b1: «Eingaben verwerfen?» über «Abbrechen». Alle Eingaben sind erfunden.
const frageSatz = (t) => {
  const gruppe = imTraining(t, 'nachfrage')[0];
  return gruppe && !gruppe.hidden ? imTraining(t, 'nachfrage-satz')[0].textContent : null;
};
const planMitFeedback = (antwort) => artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
  rueckmeldungen: LEER, schreiben: antwort?.schreiben,
});

test('6-5b1: «Abbrechen» ohne Änderung schliesst sofort, ohne Frage; Fokus auf «Feedback geben»', async () => {
  const t = planMitFeedback();
  await warten();
  t.feedbackKnopf().click();
  knopfMitText(t, 'Abbrechen').click();
  assert.equal(imTraining(t, 'formular').length, 0);
  assert.equal(t.dokument.activeElement, t.feedbackKnopf());
});

test('6-5b1: «Abbrechen» mit Eingaben fragt; «Weiter ausfüllen» lässt alles stehen; «Verwerfen» schliesst ohne Schreiben', async () => {
  const t = planMitFeedback();
  await warten();
  const notiz = ausfuellen(t);
  knopfMitText(t, 'Abbrechen').click();
  const gruppe = imTraining(t, 'nachfrage')[0];
  assert.equal(frageSatz(t), 'Deine Eingaben sind nicht gespeichert.');
  assert.equal(t.dokument.activeElement, gruppe);
  assert.equal(gruppe.gescrollt.at(-1).block, 'nearest', 'beim Abbrechen springt die Seite nicht');

  knopfMitText(t, 'Weiter ausfüllen').click();
  assert.equal(frageSatz(t), null);
  assert.equal(t.dokument.activeElement, formularHauptknopf(t));
  assert.equal(notiz.value, 'Erfundene Notiz');

  knopfMitText(t, 'Abbrechen').click();
  knopfMitText(t, 'Verwerfen').click();
  assert.equal(imTraining(t, 'formular').length, 0);
  assert.equal(t.feedbackKnopf().textContent, 'Feedback geben');
  assert.equal(t.dokument.activeElement, t.feedbackKnopf());
  await warten();
  assert.deepEqual(t.geschrieben, []);
  // Neu geöffnet: wieder die Startwerte
  t.feedbackKnopf().click();
  assert.equal(imTraining(t, 'notiz')[0].value, '');
});

test('6-5b1: Speichern läuft → Frage mit «wird gerade gespeichert»; gelingt es mit denselben Eingaben, geht das Formular zu', async () => {
  const antwort = gesteuert();
  const t = planMitFeedback(antwort);
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  knopfMitText(t, 'Abbrechen').click();
  assert.equal(frageSatz(t), 'Dein Feedback wird gerade gespeichert. Verwerfen schliesst nur das Formular.');
  await warten();
  antwort.gelingt();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 0, 'gespeichert und unverändert: zu, der Wunsch kommt');
  assert.equal(t.feedbackKnopf().textContent, 'Feedback ändern');
  assert.equal(t.dokument.activeElement, t.feedbackKnopf());
});

test('6-5b1: seit dem Senden geändert → «letzte Änderungen»; die Antwort lässt die Frage stehen, danach «frueher»', async () => {
  const antwort = gesteuert();
  const t = planMitFeedback(antwort);
  await warten();
  const notiz = ausfuellen(t);
  formularHauptknopf(t).click();
  notiz.value = 'Erfundene Notiz, danach geändert';
  notiz.ausloesen('input');
  knopfMitText(t, 'Abbrechen').click();
  const gruppe = imTraining(t, 'nachfrage')[0];
  assert.equal(frageSatz(t), 'Deine letzten Änderungen sind nicht gespeichert.');
  await warten();
  antwort.gelingt();
  await warten();
  assert.equal(frageSatz(t), 'Deine letzten Änderungen sind nicht gespeichert.', 'die Frage bleibt');
  assert.equal(t.dokument.activeElement, gruppe, 'der Fokus springt nicht');
  assert.equal(statusText(t), 'Der frühere Stand ist gespeichert.', 'der Text steht schon bereit');
  assert.equal(imTraining(t, 'speicher-status')[0].hidden, true, 'aber erst nach der Frage sichtbar');
  knopfMitText(t, 'Weiter ausfüllen').click();
  assert.equal(imTraining(t, 'speicher-status')[0].hidden, false);
  assert.equal(notiz.value, 'Erfundene Notiz, danach geändert');
});

test('6-5b1: Fehler während der Frage → Frage bleibt, danach Warnung und «Nochmals speichern»', async () => {
  const antwort = gesteuert();
  const t = planMitFeedback(antwort);
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  knopfMitText(t, 'Abbrechen').click();
  await warten();
  antwort.scheitert();
  await warten();
  assert.equal(frageSatz(t), 'Deine Eingaben sind nicht gespeichert.');
  assert.equal(warnungText(t), null, 'die Warnung wartet, bis die Frage weg ist');
  knopfMitText(t, 'Weiter ausfüllen').click();
  assert.equal(warnungText(t), 'Nicht gespeichert. Prüfe die Verbindung.');
  assert.equal(formularHauptknopf(t).textContent, 'Nochmals speichern');
});

test('6-5b1: wartender Neubau kommt erst nach dem Speichern, nicht mit der Frage', async () => {
  const antwort = gesteuert();
  const wochenplaene = {
    'plan/2026-12-28': { schema: 1, einheiten: [{ id: 'erfunden-locker', datum: '2026-12-31', titel: 'Erfunden alte Woche', schritte: [{ text: 'Erfunden', dauerMin: 30 }] }] },
    'plan/2027-01-04': { schema: 1, einheiten: [{ id: 'erfunden-neu', datum: '2027-01-04', titel: 'Erfunden neue Woche', schritte: [{ text: 'Erfunden', dauerMin: 30 }] }] },
  };
  const t = artefakt((schluessel) => schnappschuss(wochenplaene[schluessel] ?? null), { rueckmeldungen: LEER, schreiben: antwort.schreiben });
  await warten();
  ausfuellen(t);
  formularHauptknopf(t).click();
  t.zeitSetzen(new Date(2027, 0, 4, 7, 0));
  t.zurueckkehren();
  await warten();
  knopfMitText(t, 'Abbrechen').click();
  assert.ok(frageSatz(t));
  assert.match(t.text(), /Erfunden alte Woche/, 'mit der Frage noch die alte Woche');
  await warten();
  antwort.gelingt();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 0);
  assert.match(t.text(), /Erfunden neue Woche/, 'nach dem Speichern die neue Woche');
});

test('6-5b1: «Verwerfen» während des Speicherns; späte Antwort und später Fehler ändern ein neu geöffnetes Formular nicht', async () => {
  const antwort = gesteuert();
  const t = planMitFeedback(antwort);
  await warten();
  const notiz = ausfuellen(t);
  formularHauptknopf(t).click(); // Stand A läuft
  notiz.value = 'Erfundene Notiz B';
  notiz.ausloesen('input');
  formularHauptknopf(t).click(); // Stand B wartet
  knopfMitText(t, 'Abbrechen').click();
  knopfMitText(t, 'Verwerfen').click();
  assert.equal(imTraining(t, 'formular').length, 0);

  // Neu öffnen und etwas anderes eintragen
  t.feedbackKnopf().click();
  imTraining(t, 'skala-wert')[2].click();
  await warten();
  antwort.scheitert(); // Stand A scheitert
  await warten();
  assert.equal(warnungText(t), null, 'der Fehler des alten Versuchs gehört nicht zum neuen Formular');
  assert.equal(formularHauptknopf(t).textContent, 'Feedback speichern');
  await warten();
  assert.equal(t.geschrieben.length, 1, 'der wartende Stand B ist verworfen und geht nie hinaus');
});

test('6-5b1: wartender Neubau kommt erst nach «Verwerfen», nicht mit der Frage', async () => {
  const wochenplaene = {
    'plan/2026-12-28': { schema: 1, einheiten: [{ id: 'erfunden-locker', datum: '2026-12-31', titel: 'Erfunden alte Woche', schritte: [{ text: 'Erfunden', dauerMin: 30 }] }] },
    'plan/2027-01-04': { schema: 1, einheiten: [{ id: 'erfunden-neu', datum: '2027-01-04', titel: 'Erfunden neue Woche', schritte: [{ text: 'Erfunden', dauerMin: 30 }] }] },
  };
  const t = artefakt((schluessel) => schnappschuss(wochenplaene[schluessel] ?? null), { rueckmeldungen: LEER });
  await warten();
  ausfuellen(t);
  t.zeitSetzen(new Date(2027, 0, 4, 7, 0));
  t.zurueckkehren();
  await warten();
  knopfMitText(t, 'Abbrechen').click();
  assert.equal(frageSatz(t), 'Deine Eingaben sind nicht gespeichert.');
  assert.match(t.text(), /Erfunden alte Woche/, 'mit der Frage noch die alte Woche');
  knopfMitText(t, 'Weiter ausfüllen').click();
  assert.match(t.text(), /Erfunden alte Woche/, 'nach «Weiter ausfüllen» auch');
  knopfMitText(t, 'Abbrechen').click();
  knopfMitText(t, 'Verwerfen').click();
  await warten();
  assert.equal(imTraining(t, 'formular').length, 0);
  assert.match(t.text(), /Erfunden neue Woche/, 'nach «Verwerfen» die neue Woche');
  assert.deepEqual(t.geschrieben, []);
});

// Spec 006, Teil 6-6: im Artefakt rechnet das Training mit den Rückmeldungen aus dem Datenspeicher.
test('6-6: im Artefakt erscheint der Vorschlag mit Grund; bei Ladefehler «?» und der Satz', async () => {
  const frueher = {
    schema: 1,
    datum: '2026-12-24',
    einheitId: 'erfunden-frueher',
    anstrengung: 7,
    schmerzen: false,
    uebungen: [{ uebung: 'latzug', name: 'Erfundener Latzug', kg: 45, von: 8, bis: 10, ergebnis: 'oben' }],
    gespeichert: '2026-12-24T18:00:00.000Z',
  };
  const t = artefakt(() => schnappschuss(planMitLatzug(null)), {
    rueckmeldungen: () => ({ docs: [{ id: '2026-12-24_erfunden-frueher', exists: true, data: () => frueher }], metadata: { fromCache: false } }),
  });
  await warten();
  imTraining(t, 'hauptknopf')[0].click();
  const grund = imTraining(t, 'zeile-grund').map((e) => e.textContent.replaceAll(' ', ' '));
  assert.deepEqual(grund, ['Letztes Mal 45 kg, alle Sätze 10. Darum 2,5 kg mehr.']);
  assert.equal(imTraining(t, 'gewicht-zahl')[0].kinder[0].textContent, '47,5');

  const fehler = artefakt(() => schnappschuss(planMitLatzug(null)), { rueckmeldungen: () => { throw new Error('erfunden'); } });
  await warten();
  imTraining(fehler, 'hauptknopf')[0].click();
  assert.equal(imTraining(fehler, 'gewicht-zahl--unbekannt').length, 1);
  assert.equal(imTraining(fehler, 'gewichte-fehler').length, 1);
});

// Spec 006, Teil 6-7: «Notiz sprechen» im Artefakt
test('6-7: claude.use("dictation") einmal beim Start, nie abgewartet; ohne Tippen startet kein Mikrofon', async () => {
  const nachbau = diktatNachbauen();
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, diktat: nachbau.api });
  await warten();
  assert.equal(t.genutzt.filter((n) => n === 'dictation').length, 1);
  t.feedbackKnopf().click();
  const knopf = () => t.training().finden((e) => e.classList.contains('sprechen-knopf'))[0];
  assert.equal(knopf().hidden, false);
  assert.equal(nachbau.aufrufe.length, 0, 'Kriterium 12: ohne Tippen kein start()');
  knopf().click();
  assert.deepEqual(nachbau.aufrufe, [['start', { language: 'de' }]]);
});

test('6-7: claude.use("dictation") liefert null, etwas Falsches oder hängt: Formular trotzdem nutzbar', async () => {
  const ohne = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER });
  await warten();
  ohne.feedbackKnopf().click();
  assert.equal(ohne.training().finden((e) => e.classList.contains('sprechen-knopf'))[0].hidden, true);
  // Ein Datenspeicher statt der Schnittstelle zählt wie null
  const falsch = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, diktat: { doc() {} } });
  await warten();
  falsch.feedbackKnopf().click();
  assert.equal(falsch.training().finden((e) => e.classList.contains('sprechen-knopf'))[0].hidden, true);
  // Hängt die Antwort, ist der Platz frei und das Formular trotzdem da
  const haengt = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, diktat: new Promise(() => {}) });
  await warten();
  haengt.feedbackKnopf().click();
  assert.ok(haengt.training().finden((e) => e.classList.contains('sprechen'))[0].classList.contains('sprechen--platz'));
  assert.equal(haengt.training().finden((e) => e.classList.contains('formular')).length, 1);
});

test('Spec 006, Kriterium 2 und 12: nach dem Neuladen ist das Feedback da, mit gesprochener und getippter Notiz, und lässt sich ändern', async () => {
  // Gespeichertes geht in einen erfundenen Datenspeicher, den ein zweiter Start (anderes Gerät) liest
  const ablage = new Map();
  const abfrage = () => ({
    docs: [...ablage].map(([schluessel, daten]) => ({ exists: true, id: schluessel.split('/')[1], data: () => daten })),
    metadata: { fromCache: false },
  });
  const schreiben = async (schluessel, dokument) => { ablage.set(schluessel, JSON.parse(JSON.stringify(dokument))); };
  const nachbau = diktatNachbauen();
  const erstes = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: abfrage, schreiben, diktat: nachbau.api });
  await warten();
  ausfuellen(erstes, 'Getippt erfunden.');
  imTraining(erstes, 'sprechen-knopf')[0].click();
  nachbau.zustand('listening');
  nachbau.sagen(' Gesprochen erfunden.');
  formularHauptknopf(erstes).click();
  await warten();
  await warten();
  assert.equal(ablage.size, 1);

  const zweites = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: abfrage, schreiben });
  await warten();
  assert.equal(zweites.feedbackKnopf().textContent, 'Feedback ändern');
  zweites.feedbackKnopf().click();
  const notiz = imTraining(zweites, 'notiz')[0];
  assert.equal(notiz.value, 'Getippt erfunden. Gesprochen erfunden.');
  assert.equal(imTraining(zweites, 'skala-wert')[6].getAttribute('aria-pressed'), 'true');
  imTraining(zweites, 'skala-wert')[4].click();
  formularHauptknopf(zweites).click();
  await warten();
  assert.equal(zweites.geschrieben.length, 1);
  assert.equal(zweites.geschrieben[0].dokument.anstrengung, 5);
  assert.equal(zweites.geschrieben[0].dokument.notiz, 'Getippt erfunden. Gesprochen erfunden.');
});

// Spec 007, Teil 7-2: Auswertungen laden, nur lesend. Alle Werte sind erfunden.
test('Spec 007: Auswertungen der Woche beim Start, still beim Zurückkehren und mit dem Plan einer neuen Woche', async () => {
  let antworten = 0;
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
    rueckmeldungen: LEER,
    auswertungen: () => { antworten += 1; return LEER(); },
  });
  await warten();
  assert.deepEqual(t.ausgewertet, ['auswertung datum >= 2026-12-28'], 'einmal beim Start, ab Montag der Woche');
  t.zurueckkehren();
  await warten();
  assert.equal(antworten, 1, 'innert 5 Minuten nicht nochmals');
  t.vorspulen(AUFFRISCHEN_NACH_MS + MINUTE);
  t.zurueckkehren();
  await warten();
  assert.equal(antworten, 2, 'still mit dem Plan neu geladen');
  // Neuer Tag in derselben Woche: still neu, weil die letzte Antwort älter als 5 Minuten ist
  t.zeitSetzen(new Date(2027, 0, 1, 7, 0));
  t.zurueckkehren();
  await warten();
  assert.equal(antworten, 3);
  assert.equal(t.ausgewertet.at(-1), 'auswertung datum >= 2026-12-28', 'dieselbe Woche');
  // Neue Woche: mit dem Plan der neuen Woche
  t.zeitSetzen(new Date(2027, 0, 4, 7, 0));
  t.zurueckkehren();
  await warten();
  assert.deepEqual(t.ausgewertet.at(-1), 'auswertung datum >= 2027-01-04');
  assert.deepEqual(t.geschrieben, [], 'Kriterium 7: nie schreiben');
});

test('Spec 007: scheitert das Laden der Auswertungen, bleibt das Training nutzbar, das Zurückkehren lädt nochmals', async () => {
  let versuch = 0;
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
    rueckmeldungen: LEER,
    auswertungen: () => {
      versuch += 1;
      if (versuch === 1) throw new Error('erfundener Fehler');
      return LEER();
    },
  });
  await warten();
  assert.equal(t.hauptknopf().textContent, 'Training ansehen', 'das Training bleibt nutzbar');
  t.zurueckkehren();
  await warten();
  assert.equal(versuch, 2, 'ohne Antwort beim Zurückkehren sofort nochmals');
});

test('Lokal lässt sich der Testfall über die Adresse wählen (?fall=…), unbekannte gelten als «normal»', () => {
  const vorschlagSichtbar = (suche) => {
    const dokument = dokumentErstellen(kennungenAus(geruest));
    appStarten({ dokument, fenster: { location: { search: suche } }, jetzt: () => new Date(2026, 11, 31, 9, 0) });
    dokument.getElementById('woche').children.find((k) => k.getAttribute('data-datum') === '2026-12-29').click();
    return dokument.getElementById('training').textContent.includes('Kraft: Ganzkörper');
  };
  assert.equal(vorschlagSichtbar('?fall=kraft-vorschlag'), true);
  assert.equal(vorschlagSichtbar('?fall=<erfunden>'), false);
  assert.equal(vorschlagSichtbar(''), false);
});

test('Im Artefakt zählt der Testfall aus der Adresse nie', async () => {
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, suche: '?fall=kraft-vorschlag' });
  await warten();
  assert.doesNotMatch(t.dokument.body.textContent, /Ganzkörper|Schwellenlauf/, 'im Artefakt nie Testdaten');
});

test('Spec 007: lokal lässt sich der Testfall «auswertung» über die Adresse wählen, im Artefakt nie', async () => {
  const dokument = dokumentErstellen(kennungenAus(geruest));
  appStarten({ dokument, fenster: { location: { search: '?fall=auswertung' } }, jetzt: () => new Date(2026, 11, 31, 9, 0) });
  dokument.getElementById('woche').children.find((k) => k.getAttribute('data-datum') === '2026-12-28').click();
  assert.equal(dokument.getElementById('training').finden((e) => e.classList.contains('auswertung-knopf')).length, 1);

  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER, suche: '?fall=auswertung' });
  await warten();
  assert.doesNotMatch(t.dokument.body.textContent, /Erfundenes Dorf|Schwellenlauf/, 'im Artefakt nie Testdaten');
});

// Spec 008, Teil 8-2: Holen im Artefakt mit dem erfundenen Nachbau von athletedata.
const kurzWarten = async (mal = 20) => { for (let i = 0; i < mal; i += 1) await new Promise((fertig) => { setTimeout(fertig, 1); }); };

test('Spec 008: das Artefakt holt den Lauf von heute, speichert ihn neu und zeigt ihn ohne Neuladen', async () => {
  const garmin = garminNachbauErstellen('2026-12-31');
  const t = artefakt((s) => schnappschuss(s.startsWith('auswertung/') ? null : erfundenerPlan('2026-12-31')), {
    rueckmeldungen: LEER,
    mcp: await garmin.claude.use('mcp'),
  });
  await kurzWarten();
  // Spec 009: dazu Tagesform von heute und die letzte Woche, in der Reihenfolge der Warteschlange
  assert.deepEqual(t.geschrieben.map((g) => g.schluessel), ['tagesform/2026-12-31', 'auswertung/2026-12-31_erfunden-locker', 'woche/2026-12-21']);
  const geholt = t.geschrieben.find((g) => g.schluessel.startsWith('auswertung/'));
  assert.equal(geholt.dokument.coachStand, 'offen');
  assert.ok(t.gelesen.includes('auswertung/2026-12-31_erfunden-locker'), 'vor dem Schreiben gelesen');
  assert.equal(t.training().finden((e) => e.classList.contains('auswertung-knopf')).length, 1, 'ohne Neuladen');
  // Zurückkehren vor Ablauf der 5 Minuten: kein neuer Aufruf
  const vorher = garmin.aufrufe.length;
  t.zurueckkehren();
  await kurzWarten();
  assert.equal(garmin.aufrufe.length, vorher);
});

test('Spec 008: ohne athletedata (mcp ohne callTool) bleibt die Seite wie bisher, still und ohne Schreiben', async (k) => {
  const meldungen = k.mock.method(console, 'error', () => {});
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER });
  await kurzWarten();
  assert.deepEqual(t.geschrieben, []);
  assert.equal(t.hauptknopf().textContent, 'Training ansehen');
  assert.equal(meldungen.mock.callCount(), 0);
});

test('Spec 008, 8-4: ohne athletedata steht «Garmin ist nicht verbunden.» unter der Woche, die Seite bleibt bedienbar', async () => {
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), { rueckmeldungen: LEER });
  await kurzWarten();
  const status = t.dokument.getElementById('holen-status');
  assert.match(status.textContent, /Garmin ist nicht verbunden\. Prüfe athletedata in den Einstellungen von Claude\./);
  assert.equal(status.finden((e) => e.tagName === 'BUTTON').length, 0, 'kein Knopf');
  // Bedienbar: das Training lässt sich wie bisher aufklappen
  t.hauptknopf().click();
  assert.equal(t.hauptknopf().textContent, 'Training schliessen');
});

test('Fix: Montag und Dienstag ausgewertet, heute offen, die Liste antwortet mit einem Satz → Statuszeile leer', async (k) => {
  const meldungen = k.mock.method(console, 'error', () => {});
  // Erfundene Auswertungen vom Montag und Dienstag, wie sie die Abfrage liefert
  const vorhanden = testdatenErstellen('2026-12-31', 'auswertung').auswertungen
    .filter((a) => ['2026-12-28', '2026-12-29'].includes(a.daten.datum));
  assert.equal(vorhanden.length, 2);
  const aufrufe = [];
  const t = artefakt((s) => schnappschuss(s.startsWith('auswertung/') ? null : erfundenerPlan('2026-12-31')), {
    rueckmeldungen: LEER,
    auswertungen: () => ({
      docs: vorhanden.map((a) => ({ id: a.schluessel.slice('auswertung/'.length), exists: true, data: () => a.daten })),
      metadata: { fromCache: false },
    }),
    mcp: {
      callTool: async (server, werkzeug) => {
        aufrufe.push(werkzeug);
        return { content: [], payload: 'Erfunden: In diesem Zeitraum gibt es bei Garmin kein Training.' };
      },
    },
  });
  await kurzWarten();
  // Spec 009: zuerst Tagesform und Schlaf, am Ende die Liste der letzten Woche (auch sie mit einem Satz)
  assert.deepEqual(aufrufe, ['get_readiness_today', 'get_sleep', 'garmin_get_activities', 'garmin_get_activities'], 'nur Listen, keine Einzelansicht');
  const status = t.dokument.getElementById('holen-status');
  assert.equal(status.textContent, '', 'kein Satz, kein Fehler');
  assert.equal(status.finden((e) => e.tagName === 'BUTTON').length, 0, 'kein Knopf');
  // Spec 009: Auch die Liste der letzten Woche kam als Satz. Ohne gespeicherte Woche heisst das 0 Stunden.
  assert.deepEqual(t.geschrieben.map((g) => [g.schluessel, g.dokument.stunden]), [['woche/2026-12-21', 0]]);
  assert.equal(meldungen.mock.callCount(), 0);
});

// Fix zu 8-3: Der Text vom Coach kommt beim ersten Öffnen, egal in welcher Reihenfolge Rückmeldungen,
// Auswertungen und Garmin antworten. Ohne Zurückkehren, ohne Schleife. Alles erfunden.
const GUTER_COACH = { absaetze: ['Erfunden: Du bist 46 min ruhig gelaufen, im Schnitt mit 134 bpm.'] };
const GEHOLT = 'auswertung/2026-12-31_erfunden-locker';

/** Ein Versprechen, das erst mit auf() aufgeht. */
function tor() {
  let auf;
  const zu = new Promise((ja) => { auf = ja; });
  return { zu, auf: () => auf() };
}

/**
 * Ganze Seite im Artefakt mit einem Datenspeicher im Arbeitsspeicher. Rückmeldungen, Auswertungen und
 * Garmin antworten erst, wenn ihr Tor offen ist. Gezählt werden die Listen bei Garmin und die Fragen an Claude.
 * Spec 009: Tagesform, Schlaf und die Liste der letzten Woche (ab dem Montag davor) antworten ohne Tor und
 * zählen nicht zu «listen». Sie laufen in derselben Warteschlange, die Tagesform vor dem Holen.
 */
async function seiteMitCoach() {
  const tore = { rueckmeldungen: tor(), auswertungen: tor(), garmin: tor() };
  const ablage = new Map();
  const garmin = await garminNachbauErstellen('2026-12-31').claude.use('mcp');
  const listen = [];
  const fragen = [];
  const t = artefakt((s) => schnappschuss(s.startsWith('auswertung/') ? ablage.get(s) ?? null : erfundenerPlan('2026-12-31')), {
    rueckmeldungen: async () => { await tore.rueckmeldungen.zu; return LEER(); },
    auswertungen: async () => { await tore.auswertungen.zu; return LEER(); },
    schreiben: async (s, dokument) => { ablage.set(s, dokument); },
    aktualisieren: async (s, felder) => { ablage.set(s, { ...ablage.get(s), ...felder }); },
    mcp: {
      callTool: async (server, werkzeug, eingabe, ...rest) => {
        const letzteWoche = werkzeug === 'garmin_get_activities' && eingabe?.start_date === '2026-12-21';
        if (werkzeug === 'garmin_get_activities' && !letzteWoche) listen.push(werkzeug);
        if (werkzeug.startsWith('garmin_get_activities') && !letzteWoche) await tore.garmin.zu;
        return garmin.callTool(server, werkzeug, eingabe, ...rest);
      },
    },
    sample: { json: async (frage) => { fragen.push(frage); return JSON.parse(JSON.stringify(GUTER_COACH)); } },
  });
  /** Klappt die Auswertung auf und gibt die Absätze vom Coach. */
  const coachText = () => {
    t.training().finden((e) => e.classList.contains('auswertung-knopf'))[0]?.click();
    return t.training().finden((e) => e.classList.contains('coach-absatz')).map((a) => a.textContent);
  };
  return {
    t, tore, ablage, listen, fragen, coachText,
  };
}

const REIHENFOLGEN = {
  'alle gleich schnell': async ({ tore }) => {
    tore.rueckmeldungen.auf();
    tore.auswertungen.auf();
    tore.garmin.auf();
  },
  'Rückmeldungen während des Holens': async ({ tore, listen }) => {
    tore.auswertungen.auf();
    await kurzWarten();
    assert.equal(listen.length, 1, 'das Holen läuft schon');
    tore.rueckmeldungen.auf();
    await kurzWarten();
    tore.garmin.auf();
  },
  'Rückmeldungen erst nach dem Holen': async ({ tore, ablage }) => {
    tore.auswertungen.auf();
    tore.garmin.auf();
    await kurzWarten();
    assert.equal(ablage.get(GEHOLT)?.coachStand, 'offen', 'geholt, noch ohne Text');
    tore.rueckmeldungen.auf();
  },
  'Auswertungen zuletzt': async ({ tore }) => {
    tore.rueckmeldungen.auf();
    tore.garmin.auf();
    await kurzWarten();
    tore.auswertungen.auf();
  },
};

for (const [name, ablauf] of Object.entries(REIHENFOLGEN)) {
  test(`Fix 8-3: ${name} → der Text vom Coach steht beim ersten Öffnen da, einmal gefragt`, async () => {
    const s = await seiteMitCoach();
    await ablauf(s);
    await kurzWarten(40);
    assert.equal(s.ablage.get(GEHOLT)?.coachStand, 'fertig');
    assert.deepEqual(s.coachText(), GUTER_COACH.absaetze);
    // Keine Schleife: genau eine Liste bei Garmin und genau eine Frage an Claude, auch wenn man wartet
    await kurzWarten(40);
    assert.equal(s.listen.length, 1);
    assert.equal(s.fragen.length, 1);
  });
}

// Spec 009, Teil 9-2: Die ganze Seite im Artefakt. Plan, Feedback, Auswertungen und Tagesform kommen in
// jeder Reihenfolge an. Gespeichert wird immer dasselbe, und es laufen nie zwei Aufrufe gleichzeitig.
// (Die Anzeige im Kopf kommt mit Teil 9-3 und wird dann hier mitgeprüft.)
const TEILE = ['plan', 'rueckmeldungen', 'auswertungen', 'tagesform'];
const alleReihenfolgen = (liste) => (liste.length <= 1 ? [liste]
  : liste.flatMap((erstes, i) => alleReihenfolgen([...liste.slice(0, i), ...liste.slice(i + 1)]).map((rest) => [erstes, ...rest])));

async function seiteInReihenfolge(reihenfolge) {
  const tore = Object.fromEntries(TEILE.map((teil) => [teil, tor()]));
  const ablage = new Map();
  const garmin = await garminNachbauErstellen('2026-12-31').claude.use('mcp');
  let aktiv = 0;
  let hoechstens = 0;
  const aufrufe = [];
  const t = artefakt(async (s) => {
    if (s.startsWith('auswertung/')) return schnappschuss(ablage.get(s) ?? null);
    if (s === 'plan/2026-12-28') await tore.plan.zu;
    return schnappschuss(s === 'plan/2026-12-28' ? erfundenerPlan('2026-12-31') : null);
  }, {
    rueckmeldungen: async () => { await tore.rueckmeldungen.zu; return LEER(); },
    auswertungen: async () => { await tore.auswertungen.zu; return LEER(); },
    tagesformAntwort: async (s) => {
      if (s.startsWith('tagesform/')) await tore.tagesform.zu;
      return { exists: false, metadata: { fromCache: false }, data: () => undefined };
    },
    schreiben: async (s, dokument) => { ablage.set(s, dokument); },
    aktualisieren: async (s, felder) => { ablage.set(s, { ...ablage.get(s), ...felder }); },
    mcp: {
      callTool: async (...argumente) => {
        aktiv += 1;
        hoechstens = Math.max(hoechstens, aktiv);
        aufrufe.push(argumente[1]);
        try {
          await kurzWarten(2);
          return await garmin.callTool(...argumente);
        } finally {
          aktiv -= 1;
        }
      },
    },
    sample: { json: async () => JSON.parse(JSON.stringify(GUTER_COACH)) },
  });
  for (const teil of reihenfolge) {
    tore[teil].auf();
    await kurzWarten(5);
  }
  await kurzWarten(60);
  const gespeichert = [...ablage].sort(([a], [b]) => (a < b ? -1 : 1)).map(([s, d]) => [s, JSON.stringify(d)]);
  return {
    t, gespeichert, hoechstens, aufrufe,
  };
}

test('Spec 009: ganze Seite in allen 24 Ladereihenfolgen von Plan, Feedback, Auswertungen und Tagesform: immer dasselbe', async () => {
  const reihenfolgen = alleReihenfolgen(TEILE);
  assert.equal(reihenfolgen.length, 24);
  const erstes = await seiteInReihenfolge(reihenfolgen[0]);
  assert.deepEqual(erstes.gespeichert.map(([s]) => s), [GEHOLT, 'tagesform/2026-12-31', 'woche/2026-12-21']);
  assert.equal(JSON.parse(erstes.gespeichert[1][1]).wert, 71, 'erfundene Tagesform gespeichert');
  for (const reihenfolge of reihenfolgen) {
    const lauf = await seiteInReihenfolge(reihenfolge);
    const name = reihenfolge.join(' → ');
    assert.deepEqual(lauf.gespeichert, erstes.gespeichert, name);
    assert.equal(lauf.hoechstens, 1, `${name}: nie zwei Aufrufe gleichzeitig`);
    assert.deepEqual([...lauf.aufrufe].sort(), [...erstes.aufrufe].sort(), `${name}: dieselben Aufrufe, keiner doppelt`);
    assert.equal(lauf.aufrufe[0], 'get_readiness_today', `${name}: die Tagesform zuerst`);
    assert.equal(lauf.aufrufe.at(-1), 'garmin_get_activities', `${name}: die letzte Woche zuletzt`);
  }
});

test('Spec 009, Kriterium 7: bleibt die Seite über Mitternacht offen, gilt ohne Zurückkehren der neue Tag', async () => {
  const garmin = garminNachbauErstellen('2026-12-31');
  const t = artefakt(() => schnappschuss(erfundenerPlan('2026-12-31')), {
    start: new Date(2026, 11, 31, 23, 58),
    rueckmeldungen: LEER,
    mcp: await garmin.claude.use('mcp'),
  });
  await kurzWarten();
  // Beim Öffnen und direkt vor dem Schreiben gelesen, beide Male der 31. Dezember
  assert.deepEqual([...new Set(t.tagesformGelesen.filter((s) => s.startsWith('tagesform/')))], ['tagesform/2026-12-31']);
  t.vorspulen(3 * MINUTE);
  await kurzWarten();
  assert.ok(t.tagesformGelesen.includes('tagesform/2027-01-01'), 'der neue Tag liest seine eigene Tagesform');
  // Die erfundenen Antworten sind vom 31. Dezember: Für den 1. Januar wird nichts gespeichert
  assert.equal(t.geschrieben.filter((g) => g.schluessel === 'tagesform/2027-01-01').length, 0);
});

test('Spec 009, Kriterium 6: scheitert die Tagesform, kommen die Trainings trotzdem', async (k) => {
  const konsole = k.mock.method(console, 'error', () => {});
  const garmin = garminNachbauErstellen('2026-12-31', {
    antworten: {
      bereitschaft: () => { throw { code: 'not_granted', message: 'Erfundene Meldung mit 71 von 100' }; },
      schlaf: () => { throw { code: 'upstream_error', message: 'Erfundene Meldung 460 min' }; },
    },
  });
  const t = artefakt((s) => schnappschuss(s.startsWith('auswertung/') ? null : erfundenerPlan('2026-12-31')), {
    rueckmeldungen: LEER,
    mcp: await garmin.claude.use('mcp'),
  });
  await kurzWarten();
  assert.ok(t.geschrieben.some((g) => g.schluessel === GEHOLT), 'das Training ist geholt und gespeichert');
  assert.equal(t.geschrieben.some((g) => g.schluessel.startsWith('tagesform/')), false);
  assert.equal(t.training().finden((e) => e.classList.contains('auswertung-knopf')).length, 1);
  for (const aufruf of konsole.mock.calls) assert.doesNotMatch(String(aufruf.arguments), /71|460|Erfundene Meldung/);
});
