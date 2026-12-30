// Tests für das Holen und Speichern von Tagesform, Schlaf und Woche (Spec 009, Teil 9-2).
// Alle Werte sind erfunden. Der Datenspeicher und athletedata sind Nachbauten im Arbeitsspeicher.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { RANG, verbindungErstellen } from '../src/athletedata.js';
import {
  MIT_TAGESFORM_NACH_MS, OHNE_TAGESFORM_NACH_MS, WERKZEUGE_TAGESFORM, WOCHE_NEU_NACH_MS, tagesformHolenErstellen,
} from '../src/tagesformholen.js';

const HEUTE = '2026-12-31'; // Donnerstag
const MONTAG = '2026-12-21'; // Montag der Woche davor
const MINUTE = 60 * 1000;
const SATZ = 'Erfunden: Für heute gibt es noch keine Daten.';

const BEREITSCHAFT = (datum = HEUTE, mehr = {}) => ({
  status: 'ok', as_of: datum, readiness_score: 71, verdict: 'erfunden',
  context: { hrv: 45, hrv_baseline_60d: 41, hrv_z: 0.5, resting_hr: 54, rhr_baseline_60d: 55, rhr_z: -0.2 },
  ...mehr,
});
const SCHLAF = (mehr = {}) => ({ nights: [{ date: HEUTE, asleep_min: 460, score: 82, ...mehr }] });
const LISTE = {
  activities: [
    { activityId: 90000001, activityName: 'Erfundener Lauf', activityType: 'RUNNING', local_date: '2026-12-22', startTimeInSeconds: 1, durationInSeconds: 3600 },
    { activityId: 90000002, activityName: 'Erfundene Kraft', activityType: 'STRENGTH_TRAINING', local_date: '2026-12-24', startTimeInSeconds: 2, durationInSeconds: 1800 },
    { activityId: 90000003, activityName: 'Erfundener Spaziergang', activityType: 'WALKING', local_date: '2026-12-25', startTimeInSeconds: 3, durationInSeconds: 3600 },
  ],
};
const PLAN_LETZTE_WOCHE = {
  schema: 1,
  einheiten: [
    { id: 'erfunden-lauf', datum: '2026-12-22', art: 'lauf', titel: 'Erfunden', dauerMin: 60, schritte: [{ text: 'Erfunden', dauerMin: 60 }] },
    { id: 'erfunden-kraft', datum: '2026-12-24', art: 'kraft', titel: 'Erfunden', dauerMin: 45, schritte: [{ text: 'Erfunden', dauerMin: 45 }] },
  ],
};

const ruhe = async (mal = 30) => { for (let i = 0; i < mal; i += 1) await Promise.resolve(); };

/**
 * Nachbau: Datenspeicher (Map), athletedata (antworten je Werkzeug: Wert, Satz-Text oder Funktion),
 * Uhr mit vorspulen. Zählt gleichzeitig laufende Aufrufe und hält die Reihenfolge fest.
 */
function umgebung({
  start = new Date(2026, 11, 31, 7, 0), dokumente = {}, antworten = {}, wocheBereit = true, mitMcp = true, verbindung,
} = {}) {
  let zeit = start.getTime();
  let nummer = 0;
  const uhren = new Map();
  const zeitgeber = {
    setTimeout: (f, ms) => { nummer += 1; uhren.set(nummer, { f, bis: zeit + ms }); return nummer; },
    clearTimeout: (id) => { uhren.delete(id); },
  };
  const ablage = new Map(Object.entries(dokumente));
  const gelesen = [];
  const geschrieben = [];
  const aufrufe = [];
  const eingaben = [];
  let aktiv = 0;
  let hoechstens = 0;
  const standard = {
    [WERKZEUGE_TAGESFORM.bereitschaft]: BEREITSCHAFT(),
    [WERKZEUGE_TAGESFORM.schlaf]: SCHLAF(),
    [WERKZEUGE_TAGESFORM.liste]: LISTE,
  };
  const db = {
    doc: (schluessel) => ({
      get: async () => {
        gelesen.push(schluessel);
        const roh = ablage.get(schluessel);
        if (typeof roh === 'function') return roh();
        return { exists: roh !== undefined, metadata: { fromCache: false }, data: () => (roh === undefined ? undefined : structuredClone(roh)) };
      },
      set: async (dokument) => {
        geschrieben.push({ schluessel, dokument: structuredClone(dokument) });
        ablage.set(schluessel, structuredClone(dokument));
      },
    }),
  };
  const mcp = {
    callTool: async (server, werkzeug, eingabe) => {
      aktiv += 1;
      hoechstens = Math.max(hoechstens, aktiv);
      aufrufe.push(werkzeug);
      eingaben.push([werkzeug, eingabe]);
      try {
        await ruhe(3);
        const ersatz = werkzeug in antworten ? antworten[werkzeug] : standard[werkzeug];
        const wert = typeof ersatz === 'function' ? await ersatz(eingabe) : ersatz;
        return { content: [], payload: typeof wert === 'string' ? wert : JSON.stringify(wert) };
      } finally {
        aktiv -= 1;
      }
    },
  };
  const claude = { use: async (name) => (name === 'mcp' ? (mitMcp ? mcp : null) : db) };
  const meldungen = [];
  const lage = { heuteIso: HEUTE, wocheBereit };
  const holer = tagesformHolenErstellen({
    claude,
    zeitgeber,
    verbindung: verbindung?.({ claude, zeitgeber }),
    jetzt: () => new Date(zeit),
    lage: () => ({ ...lage }),
    melden: (stand) => meldungen.push({ ...structuredClone(stand), aufrufeBisher: aufrufe.length }),
  });
  return {
    holer,
    ablage,
    gelesen,
    geschrieben,
    aufrufe,
    eingaben,
    meldungen,
    lage,
    claude,
    zeitgeber,
    hoechstens: () => hoechstens,
    letzte: () => meldungen.at(-1),
    vorspulen(ms) {
      zeit += ms;
      for (const [id, uhr] of [...uhren]) if (uhr.bis <= zeit) { uhren.delete(id); uhr.f(); }
    },
    async versuchen() {
      await holer.versuchen();
      await ruhe();
    },
  };
}

const gespeicherteTagesform = (mehr = {}) => ({
  schema: 1, datum: HEUTE, stand: '2026-12-31T05:50:00.000Z', wert: 66,
  hrv: { ms: 44, normal: 41, z: 0.4 }, ruhepuls: { bpm: 55, normal: 55, z: 0 }, schlaf: { min: 450, wert: 80 }, ...mehr,
});

test('Erstes Öffnen: Gespeichertes lesen, dann Tagesform und Schlaf, danach die Woche; alles gespeichert', async () => {
  const u = umgebung({ dokumente: { [`plan/${MONTAG}`]: PLAN_LETZTE_WOCHE } });
  await u.versuchen();
  assert.deepEqual(u.gelesen.slice(0, 2), [`tagesform/${HEUTE}`, `woche/${MONTAG}`], 'zuerst das Gespeicherte');
  assert.deepEqual(u.aufrufe, ['get_readiness_today', 'get_sleep', 'garmin_get_activities']);
  assert.deepEqual(u.eingaben[0][1], {}, 'Tagesform ohne Eingabe');
  assert.deepEqual(u.eingaben[1][1], { days: 2 }, 'Schlaf der letzten zwei Nächte');
  assert.deepEqual(u.eingaben[2][1], { start_date: MONTAG, end_date: '2026-12-27', limit: 50 });
  assert.deepEqual(u.geschrieben.map((g) => g.schluessel), [`tagesform/${HEUTE}`, `woche/${MONTAG}`]);
  const tagesform = u.geschrieben[0].dokument;
  assert.equal(tagesform.schema, 1);
  assert.equal(tagesform.datum, HEUTE);
  assert.equal(tagesform.wert, 71);
  assert.deepEqual(tagesform.hrv, { ms: 45, normal: 41, z: 0.5 });
  assert.deepEqual(tagesform.ruhepuls, { bpm: 54, normal: 55, z: -0.2 });
  assert.deepEqual(tagesform.schlaf, { min: 460, wert: 82 });
  assert.ok(Number.isFinite(Date.parse(tagesform.stand)));
  // Lauf 1 h + Kraft 0,5 h; der Spaziergang zählt nicht. Geplant 60 + 45 Minuten.
  const woche = u.geschrieben[1].dokument;
  assert.deepEqual({ ...woche, stand: undefined }, { schema: 1, montag: MONTAG, stunden: 1.5, geplantStunden: 1.75, stand: undefined });
  assert.equal(u.letzte().lage, 'da');
  assert.equal(u.letzte().fehler, null);
  assert.equal(u.hoechstens(), 1, 'nie zwei Aufrufe gleichzeitig');
});

test('Kriterium 5: zweites Öffnen zeigt das Gespeicherte vor jedem Aufruf und ruft vor 60 Minuten nichts', async () => {
  const u = umgebung({
    start: new Date('2026-12-31T06:30:00.000Z'),
    dokumente: {
      [`tagesform/${HEUTE}`]: gespeicherteTagesform(),
      [`woche/${MONTAG}`]: { schema: 1, montag: MONTAG, stand: '2026-12-29T06:00:00.000Z', stunden: 4.5, geplantStunden: 5 },
    },
  });
  await u.versuchen();
  const erste = u.meldungen.find((m) => m.tagesform !== null);
  assert.equal(erste.aufrufeBisher, 0, 'vor jedem Aufruf gemeldet');
  assert.equal(erste.tagesform.wert, 66);
  assert.equal(erste.woche.stunden, 4.5);
  assert.equal(erste.lage, 'da');
  assert.deepEqual(u.aufrufe, [], 'erst 40 Minuten her, am Donnerstag keine neue Woche');
  assert.deepEqual(u.geschrieben, []);
});

test('60 Minuten mit Tagesform von heute, 5 Minuten ohne; Zurückkehren holt erst dann wieder', async () => {
  const mit = umgebung();
  await mit.versuchen();
  assert.equal(mit.aufrufe.filter((a) => a === 'get_readiness_today').length, 1);
  mit.vorspulen(MIT_TAGESFORM_NACH_MS - MINUTE);
  await mit.versuchen();
  assert.equal(mit.aufrufe.filter((a) => a === 'get_readiness_today').length, 1, 'vor 60 Minuten nicht');
  mit.vorspulen(MINUTE);
  await mit.versuchen();
  assert.equal(mit.aufrufe.filter((a) => a === 'get_readiness_today').length, 2, 'nach 60 Minuten wieder');

  const ohne = umgebung({ antworten: { get_readiness_today: SATZ } });
  await ohne.versuchen();
  ohne.vorspulen(OHNE_TAGESFORM_NACH_MS - MINUTE);
  await ohne.versuchen();
  assert.equal(ohne.aufrufe.filter((a) => a === 'get_readiness_today').length, 1, 'vor 5 Minuten nicht');
  ohne.vorspulen(MINUTE);
  await ohne.versuchen();
  assert.equal(ohne.aufrufe.filter((a) => a === 'get_readiness_today').length, 2, 'nach 5 Minuten wieder');
});

test('Gleicht der Schlaf noch ab (still_syncing), wird nach 5 Minuten wieder geholt, auch mit Tagesform', async () => {
  const u = umgebung({ antworten: { get_sleep: SCHLAF({ still_syncing: true }) } });
  await u.versuchen();
  u.vorspulen(OHNE_TAGESFORM_NACH_MS);
  await u.versuchen();
  assert.equal(u.aufrufe.filter((a) => a === 'get_sleep').length, 2);
  assert.equal(u.geschrieben[0].dokument.still_syncing, undefined, '«still_syncing» wird nicht gespeichert');
});

test('Kriterium 11: jedes Werkzeug darf statt Daten einen Satz schicken', async (k) => {
  const konsole = k.mock.method(console, 'error', () => {});
  // Tagesform als Satz: keine Tagesform von heute, der Schlaf kommt trotzdem
  const a = umgebung({ antworten: { get_readiness_today: SATZ } });
  await a.versuchen();
  assert.equal(a.letzte().lage, 'keine');
  assert.equal(a.letzte().fehler, null, 'ein Satz ist kein Fehler');
  assert.equal(a.geschrieben[0].dokument.wert, undefined);
  assert.deepEqual(a.geschrieben[0].dokument.schlaf, { min: 460, wert: 82 });

  // Schlaf als Satz: Tagesform ohne Schlaf
  const b = umgebung({ antworten: { get_sleep: SATZ } });
  await b.versuchen();
  assert.equal(b.letzte().lage, 'da');
  assert.equal(b.geschrieben[0].dokument.wert, 71);
  assert.equal(b.geschrieben[0].dokument.schlaf, undefined);

  // Beide als Satz: nichts zu speichern
  const c = umgebung({ antworten: { get_readiness_today: SATZ, get_sleep: SATZ }, wocheBereit: false });
  await c.versuchen();
  assert.deepEqual(c.geschrieben, []);
  assert.equal(c.letzte().lage, 'keine');

  // Liste als Satz, nichts gespeichert: 0 Stunden
  const d = umgebung({ antworten: { garmin_get_activities: SATZ } });
  await d.versuchen();
  assert.deepEqual(d.geschrieben.find((g) => g.schluessel === `woche/${MONTAG}`).dokument.stunden, 0);
  assert.equal(d.letzte().fehler, null);

  // Liste als Satz, Woche gespeichert (auch wenn das erste Lesen scheiterte): der Wert bleibt
  let erstesMal = true;
  const gespeichert = { schema: 1, montag: MONTAG, stand: '2026-12-21T06:00:00.000Z', stunden: 4.5 };
  const e = umgebung({
    start: new Date(2026, 11, 21, 9, 0),
    antworten: { garmin_get_activities: SATZ },
    dokumente: {
      [`woche/${'2026-12-14'}`]: () => {
        if (erstesMal) {
          erstesMal = false;
          throw { code: 'erfunden' };
        }
        return { exists: true, metadata: { fromCache: false }, data: () => ({ ...gespeichert, montag: '2026-12-14' }) };
      },
    },
  });
  e.lage.heuteIso = '2026-12-21';
  await e.versuchen();
  assert.equal(e.geschrieben.filter((g) => g.schluessel.startsWith('woche/')).length, 0, 'nie mit 0 überschrieben');
  assert.equal(e.letzte().woche.stunden, 4.5);
  assert.equal(konsole.mock.callCount(), 0);
});

test('Kriterium 1 und Abschnitt 3: eine Tagesform von gestern wird nie gezeigt und nie gespeichert', async () => {
  const u = umgebung({ antworten: { get_readiness_today: BEREITSCHAFT('2026-12-30'), get_sleep: SATZ }, wocheBereit: false });
  await u.versuchen();
  assert.equal(u.letzte().tagesform, null);
  assert.equal(u.letzte().lage, 'keine');
  assert.deepEqual(u.geschrieben, []);
});

test('Kriterium 7 und 9: wird es während des Holens Mitternacht, wird nichts geschrieben und nichts gemeldet', async () => {
  let u;
  u = umgebung({
    start: new Date(2026, 11, 31, 23, 59, 50),
    wocheBereit: false,
    antworten: {
      get_sleep: () => {
        u.vorspulen(20 * 1000);
        return SCHLAF();
      },
    },
  });
  await u.versuchen();
  assert.deepEqual(u.geschrieben, [], 'der alte Tag wird nie geändert');
});

test('Neuer Tag: Zustand von gestern gilt nicht mehr, gelesen und geschrieben wird nur heute', async () => {
  const u = umgebung({ wocheBereit: false });
  await u.versuchen();
  assert.equal(u.letzte().tagesform.wert, 71);
  u.vorspulen(24 * 60 * MINUTE);
  u.lage.heuteIso = '2027-01-01';
  const vorher = u.meldungen.length;
  await u.holer.versuchen();
  assert.equal(u.meldungen[vorher].heuteIso, '2027-01-01');
  assert.equal(u.meldungen[vorher].tagesform, null, 'nie die Tagesform von gestern als heutige');
  assert.equal(u.meldungen[vorher].lage, 'laden');
  await u.versuchen();
  assert.ok(u.gelesen.includes('tagesform/2027-01-01'));
  // Die Antworten sind vom 31. Dezember (Nachbau): Für den 1. Januar gibt es nichts zu speichern
  assert.deepEqual(u.geschrieben.map((g) => g.schluessel), [`tagesform/${HEUTE}`]);
  assert.equal(u.letzte().tagesform, null);
  assert.equal(u.letzte().lage, 'keine');
});

test('Gespeichert wird nur, wenn sich etwas geändert hat, und nie ein Wert durch «fehlt» ersetzt', async () => {
  const gleich = umgebung({
    wocheBereit: false,
    dokumente: { [`tagesform/${HEUTE}`]: gespeicherteTagesform({ wert: 71, hrv: { ms: 45, normal: 41, z: 0.5 }, ruhepuls: { bpm: 54, normal: 55, z: -0.2 }, schlaf: { min: 460, wert: 82 }, stand: '2026-12-31T04:00:00.000Z' }) },
  });
  await gleich.versuchen();
  assert.equal(gleich.aufrufe.length, 2, 'über 60 Minuten her: geholt');
  assert.deepEqual(gleich.geschrieben, [], 'gleiche Werte: nicht geschrieben');

  const ohneHrv = BEREITSCHAFT();
  delete ohneHrv.context.hrv;
  delete ohneHrv.context.hrv_z;
  const teil = umgebung({
    wocheBereit: false,
    antworten: { get_readiness_today: ohneHrv, get_sleep: SATZ },
    dokumente: { [`tagesform/${HEUTE}`]: gespeicherteTagesform({ stand: '2026-12-31T04:00:00.000Z' }) },
  });
  await teil.versuchen();
  assert.equal(teil.geschrieben.length, 1);
  assert.deepEqual(teil.geschrieben[0].dokument.hrv, { ms: 44, normal: 41, z: 0.4 }, 'HRV bleibt');
  assert.deepEqual(teil.geschrieben[0].dokument.schlaf, { min: 450, wert: 80 }, 'Schlaf bleibt');
  assert.equal(teil.geschrieben[0].dokument.wert, 71);
});

test('Nie überschrieben: höheres schema, unlesbares Dokument oder Fehlen nur im Zwischenspeicher', async () => {
  const faelle = {
    'schema 2': () => ({ exists: true, metadata: { fromCache: false }, data: () => ({ schema: 2, datum: HEUTE }) }),
    unlesbar: () => ({ exists: true, metadata: { fromCache: false }, data: () => 'Erfundener Text' }),
    'nur im Zwischenspeicher fehlend': () => ({ exists: false, metadata: { fromCache: true }, data: () => undefined }),
    'Lesen scheitert': () => { throw { code: 'erfunden' }; },
  };
  for (const [fall, antwort] of Object.entries(faelle)) {
    const u = umgebung({ wocheBereit: false, dokumente: { [`tagesform/${HEUTE}`]: antwort } });
    await u.versuchen();
    assert.deepEqual(u.geschrieben, [], fall);
    assert.equal(u.letzte().tagesform?.wert, 71, `${fall}: gezeigt wird trotzdem`);
  }
});

test('Fehler: Tagesform scheitert, der Schlaf kommt trotzdem; Grund nur aus dem Code', async (k) => {
  const konsole = k.mock.method(console, 'error', () => {});
  const u = umgebung({
    wocheBereit: false,
    antworten: { get_readiness_today: () => { throw { code: 'not_granted', message: 'Erfundene Meldung 71 von 100' }; } },
  });
  await u.versuchen();
  assert.deepEqual(u.aufrufe, ['get_readiness_today', 'get_sleep']);
  assert.equal(u.letzte().lage, 'fehler');
  assert.equal(u.letzte().fehler, 'erlaubnis');
  assert.deepEqual(u.geschrieben[0].dokument.schlaf, { min: 460, wert: 82 });
  assert.equal(konsole.mock.callCount(), 0, 'nichts in der Konsole');

  const ohne = umgebung({ mitMcp: false, wocheBereit: false });
  await ohne.versuchen();
  assert.equal(ohne.letzte().fehler, 'verbindung');
  assert.deepEqual(ohne.geschrieben, []);

  // Mit gespeicherter Tagesform von heute bleibt sie stehen: «da» und dazu der Fehler
  const mitWert = umgebung({
    mitMcp: false,
    wocheBereit: false,
    dokumente: { [`tagesform/${HEUTE}`]: gespeicherteTagesform({ stand: '2026-12-31T04:00:00.000Z' }) },
  });
  await mitWert.versuchen();
  assert.equal(mitWert.letzte().lage, 'da');
  assert.equal(mitWert.letzte().fehler, 'verbindung');
});

test('Eine Seite, die beim Melden wirft, bekommt nur einen festen Satz in die Konsole', async (k) => {
  const konsole = k.mock.method(console, 'error', () => {});
  const holer = tagesformHolenErstellen({
    claude: null,
    zeitgeber: { setTimeout: () => 0, clearTimeout: () => {} },
    lage: () => ({ heuteIso: HEUTE }),
    melden: () => { throw new Error('Erfunden 71'); },
  });
  await holer.versuchen();
  await ruhe();
  assert.ok(konsole.mock.callCount() >= 1);
  for (const aufruf of konsole.mock.calls) assert.deepEqual(aufruf.arguments, ['CanDo: Tagesform lässt sich nicht anzeigen']);
});

test('Die Woche: erst wenn Plan und Auswertungen geantwortet haben, danach nur Montag und Dienstag nach 60 Minuten', async () => {
  const warten = umgebung({ wocheBereit: false });
  await warten.versuchen();
  assert.equal(warten.aufrufe.includes('garmin_get_activities'), false, 'wartet auf Plan und Auswertungen');
  warten.lage.wocheBereit = true;
  await warten.versuchen();
  assert.equal(warten.aufrufe.filter((a) => a === 'garmin_get_activities').length, 1);
  warten.vorspulen(WOCHE_NEU_NACH_MS);
  await warten.versuchen();
  assert.equal(warten.aufrufe.filter((a) => a === 'garmin_get_activities').length, 1, 'am Donnerstag nicht nochmals');

  const montag = umgebung({ start: new Date(2026, 11, 28, 7, 0) });
  montag.lage.heuteIso = '2026-12-28';
  await montag.versuchen();
  montag.vorspulen(WOCHE_NEU_NACH_MS - MINUTE);
  await montag.versuchen();
  assert.equal(montag.aufrufe.filter((a) => a === 'garmin_get_activities').length, 1, 'vor 60 Minuten nicht');
  montag.vorspulen(MINUTE);
  await montag.versuchen();
  assert.equal(montag.aufrufe.filter((a) => a === 'garmin_get_activities').length, 2, 'am Montag nach 60 Minuten');
});

test('Die Woche ohne Plan von damals: ohne geplante Stunden; fehlt eine Dauer, bleibt der alte Wert', async () => {
  const ohnePlan = umgebung();
  await ohnePlan.versuchen();
  const woche = ohnePlan.geschrieben.find((g) => g.schluessel === `woche/${MONTAG}`).dokument;
  assert.equal(woche.geplantStunden, undefined);

  const unklar = structuredClone(PLAN_LETZTE_WOCHE);
  unklar.einheiten[0].datum = '2026-12-15';
  unklar.einheiten[1].datum = '2026-12-17';
  delete unklar.einheiten[1].dauerMin;
  const alt = umgebung({
    start: new Date(2026, 11, 22, 9, 0),
    dokumente: {
      'plan/2026-12-14': unklar,
      'woche/2026-12-14': { schema: 1, montag: '2026-12-14', stand: '2026-12-21T06:00:00.000Z', stunden: 1, geplantStunden: 5 },
    },
    antworten: {
      garmin_get_activities: {
        activities: [{ ...LISTE.activities[0], local_date: '2026-12-15' }, { ...LISTE.activities[1], local_date: '2026-12-17' }],
      },
    },
  });
  alt.lage.heuteIso = '2026-12-22';
  await alt.versuchen();
  const neu = alt.geschrieben.find((g) => g.schluessel === 'woche/2026-12-14').dokument;
  assert.equal(neu.stunden, 1.5, 'neu gezählt');
  assert.equal(neu.geplantStunden, 5, 'der alte Plan-Wert bleibt, weil eine Dauer fehlt');
});

test('Kriterium 6 und Spec 008: gemeinsame Warteschlange mit dem Holen der Trainings, nie zwei Aufrufe gleichzeitig', async () => {
  let gemeinsam;
  const u = umgebung({
    verbindung: (optionen) => {
      gemeinsam = verbindungErstellen(optionen);
      return gemeinsam;
    },
  });
  // Das Holen der Trainings reiht sich im selben Moment ein (Rang 2): Es kommt nach der Tagesform
  const mcp = await u.claude.use('mcp');
  const trainings = gemeinsam.exklusiv(RANG.trainings, () => gemeinsam.rufenRoh(mcp, 'garmin_get_activities', { start_date: HEUTE, end_date: HEUTE, limit: 50 }));
  await Promise.all([u.versuchen(), trainings]);
  await ruhe();
  assert.deepEqual(u.eingaben.map(([w, e]) => (w === 'garmin_get_activities' ? `${w} ${e.start_date}` : w)), [
    'get_readiness_today', 'get_sleep', `garmin_get_activities ${HEUTE}`, `garmin_get_activities ${MONTAG}`,
  ]);
  assert.equal(u.hoechstens(), 1);
});

test('Hängt die Tagesform, wartet alles Weitere, bis sie antwortet', async () => {
  let antworten = null;
  const u = umgebung({
    // Nur die erste Anfrage hängt, die nächste antwortet gleich
    antworten: { get_readiness_today: () => (antworten === null ? new Promise((ja) => { antworten = ja; }) : BEREITSCHAFT()) },
  });
  const lauf = u.holer.versuchen();
  await ruhe(60);
  u.vorspulen(60 * 1000);
  await ruhe(60);
  assert.deepEqual(u.aufrufe, ['get_readiness_today'], 'nach der Frist kein weiterer Aufruf, auch nicht der Schlaf');
  assert.equal(u.letzte().lage, 'fehler');
  antworten(BEREITSCHAFT());
  await lauf;
  await ruhe();
  // Die Woche wartete in der Schlange und kommt jetzt; die Tagesform erst nach 5 Minuten wieder
  assert.deepEqual(u.aufrufe, ['get_readiness_today', 'garmin_get_activities']);
  u.vorspulen(OHNE_TAGESFORM_NACH_MS);
  await u.versuchen();
  assert.equal(u.hoechstens(), 1);
  assert.deepEqual(u.aufrufe.slice(2), ['get_readiness_today', 'get_sleep'], 'danach geht es weiter');
});

test('versuchen() mehrmals im selben Moment reiht jede Arbeit nur einmal ein', async () => {
  const u = umgebung();
  await Promise.all([u.holer.versuchen(), u.holer.versuchen(), u.holer.versuchen()]);
  await ruhe();
  assert.deepEqual(u.aufrufe, ['get_readiness_today', 'get_sleep', 'garmin_get_activities']);
});

test('Abschnitt 7 und Sicherheit: der Code ruft nur die drei Werkzeuge und schreibt nur tagesform/<heute> und woche/<Montag>', () => {
  const code = fs.readFileSync(new URL('../src/tagesformholen.js', import.meta.url), 'utf8');
  const namen = [...code.matchAll(/'((?:garmin|get)_[a-z_]+)'/g)].map((t) => t[1]);
  assert.deepEqual([...new Set(namen)].sort(), ['garmin_get_activities', 'get_readiness_today', 'get_sleep']);
  assert.doesNotMatch(code, /\.update\(|\.delete\(|\.collection\(/, 'nie update, delete oder Abfragen');
  const schreibstellen = [...code.matchAll(/\.set\(/g)].length;
  assert.equal(schreibstellen, 2, 'genau zwei Schreibstellen');
  assert.match(code, /vorher\.db\.doc\(schluessel\)\.set\(\{ schema: TAGESFORM_SCHEMA/);
  assert.match(code, /vorher\.db\.doc\(schluessel\)\.set\(\{ schema: WOCHE_SCHEMA/);
  assert.doesNotMatch(code, /console\.(log|warn|info)/);
  // Nur feste Sätze in der Konsole
  for (const [, satz] of code.matchAll(/console\.error\(([^)]*)\)/g)) assert.match(satz, /^'CanDo: [^']+'$/);
});
