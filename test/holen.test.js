// Tests zum Holen und Speichern (Spec 008, Teil 8-2). athletedata und der Datenspeicher sind
// nachgebaut (garminNachbauErstellen aus den Testdaten). Alle Antworten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  ATHLETEDATA, FRIST_MS, HOECHSTENS_TRAININGS, HOLT_MELDEN_NACH_MS, NEU_HOLEN_NACH_MS, WERKZEUGE,
  WIEDERHOLEN_HOECHSTENS_MS, WIEDERHOLEN_MS, auswertungZumSchreiben, fehlerGrund, holenErstellen, wiederholenNachMs,
} from '../src/holen.js';
import { garminNachbauErstellen, testdatenErstellen } from '../src/testdaten.js';

const HEUTE = '2026-12-31';
const SCHLUESSEL = `auswertung/${HEUTE}_erfunden-locker`;
const WERKZEUG_NAMEN = Object.values(WERKZEUGE);

/** Zeitgeber, der nur mit «vorspulen» läuft. */
function uhrErstellen(start = new Date(2026, 11, 31, 9, 0)) {
  let zeit = start.getTime();
  let nummer = 0;
  const uhren = new Map();
  return {
    zeitgeber: {
      setTimeout: (f, ms) => { nummer += 1; uhren.set(nummer, { f, bis: zeit + ms }); return nummer; },
      clearTimeout: (id) => { uhren.delete(id); },
    },
    jetzt: () => new Date(zeit),
    vorspulen(ms) {
      zeit += ms;
      for (const [id, uhr] of [...uhren]) if (uhr.bis <= zeit) { uhren.delete(id); uhr.f(); }
    },
    offen: () => uhren.size,
  };
}

/** Wartet, bis alle offenen Versprechen und Zeitgeber mit 0 ms erledigt sind. */
const warten = () => new Promise((fertig) => { setTimeout(fertig, 5); });

/**
 * Holen mit Nachbau. Zählt, wie viele Aufrufe gleichzeitig laufen («hoechstensGleichzeitig»).
 * Optionen gehen an garminNachbauErstellen. «lage» ersetzt Teile der Lage.
 */
function holenMit({ lage = {}, plan, rueckmeldungen = [], ...nachbauOptionen } = {}) {
  const daten = testdatenErstellen(HEUTE);
  const nachbau = garminNachbauErstellen(HEUTE, nachbauOptionen);
  let laufend = 0;
  let hoechstensGleichzeitig = 0;
  const zaehlen = (arbeit) => async (...werte) => {
    laufend += 1;
    hoechstensGleichzeitig = Math.max(hoechstensGleichzeitig, laufend);
    try {
      return await arbeit(...werte);
    } finally {
      laufend -= 1;
    }
  };
  const genutzt = [];
  const claude = {
    use: async (name) => {
      genutzt.push(name);
      const ns = await nachbau.claude.use(name);
      if (name === 'mcp' && ns) return { callTool: zaehlen(ns.callTool) };
      if (name === 'db') {
        return {
          doc: (s) => {
            const d = ns.doc(s);
            // Nur get, set und update (Text vom Coach, coachfragen.js) gibt es: delete würde hier scheitern
            return { get: zaehlen(d.get), set: zaehlen(d.set), update: zaehlen(d.update) };
          },
        };
      }
      return ns;
    },
  };
  const uhr = uhrErstellen();
  const meldungen = [];
  const dazu = [];
  const holen = holenErstellen({
    claude,
    zeitgeber: uhr.zeitgeber,
    jetzt: uhr.jetzt,
    lage: () => ({
      heuteIso: HEUTE,
      plan: { zustand: 'da', daten: plan ?? daten.plan },
      auswertungen: { zustand: 'da', daten: nachbauOptionen.auswertungen ?? [] },
      rueckmeldungen: { zustand: 'da', daten: rueckmeldungen },
      ...lage,
    }),
    dazu: (eintrag) => dazu.push(eintrag),
    melden: (stand) => meldungen.push(stand),
  });
  return {
    holen, nachbau, uhr, meldungen, dazu, genutzt, gleichzeitig: () => hoechstensGleichzeitig,
  };
}

test('Kriterium 1: ein Lauf von heute wird gespeichert und gemeldet, ohne dass Can etwas tippt', async () => {
  const t = holenMit();
  await t.holen.versuchen();
  assert.deepEqual([...t.nachbau.gespeichert.keys()], [SCHLUESSEL]);
  const dokument = t.nachbau.gespeichert.get(SCHLUESSEL);
  assert.equal(dokument.quelleId, '11111111111');
  assert.equal(dokument.coachStand, 'offen');
  assert.equal(dokument.titel, 'Lockerer Lauf', 'Titel aus dem Plan');
  assert.equal(dokument.ort, 'Musterstadt');
  assert.equal(dokument.art, 'lauf');
  assert.ok(dokument.verlauf.puls.length > 2 && dokument.verlauf.pace.length > 2);
  assert.ok(dokument.strecke.breite.length > 2);
  assert.equal(dokument.zonen.length, 5);
  // Auch die geschätzte Pace im Plan wird zum Ziel (Entscheid von Can)
  assert.deepEqual(dokument.ziel, { puls: { von: 130, bis: 145 }, pace: { vonSek: 340, bisSek: 360 } });
  assert.deepEqual(t.dazu, [{ schluessel: SCHLUESSEL, daten: dokument }]);
  assert.deepEqual(t.meldungen, [{ zustand: 'still' }]);
  // Der Spaziergang wird nie einzeln abgefragt und nicht gespeichert
  assert.equal(t.nachbau.gespeichert.size, 1);
  assert.equal(t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.detail).length, 1);
});

test('Kriterium 1: beim nächsten Öffnen gibt es für ein gespeichertes Training keinen Aufruf mehr', async () => {
  const erstes = holenMit();
  await erstes.holen.versuchen();
  const gespeichert = [...erstes.nachbau.gespeichert].map(([schluessel, daten]) => ({ schluessel, daten }));
  // Neues Öffnen: Die Auswertung ist geladen. Der Rest der Woche hat keine Auswertung, darum fragt
  // die App die Liste, aber nie mehr Einzelansicht oder Verlauf für den Lauf von heute.
  const zweites = holenMit({ auswertungen: gespeichert });
  await zweites.holen.versuchen();
  assert.equal(zweites.nachbau.aufrufe.filter((a) => a === WERKZEUGE.detail || a === WERKZEUGE.verlauf).length, 0);
  assert.equal(zweites.nachbau.gespeichert.size, 0);
  // Fehlt in der Woche gar nichts mehr, gibt es keinen Aufruf bei Garmin. Der Text vom Coach ist
  // aber noch «offen» (8-3): Darum fragt die App nach «sample». Hier gibt es keins, also bleibt alles.
  const plan = { schema: 1, einheiten: [{ datum: HEUTE, id: 'erfunden-locker', art: 'lauf', titel: 'Lockerer Lauf', dauerMin: 45 }] };
  const drittes = holenMit({ auswertungen: gespeichert, plan });
  await drittes.holen.versuchen();
  assert.deepEqual(drittes.nachbau.aufrufe, []);
  assert.deepEqual(drittes.genutzt, ['sample']);
  // Ist der Text fertig, gibt es überhaupt keinen Aufruf
  const fertig = gespeichert.map((e) => ({ ...e, daten: { ...e.daten, coachStand: 'fertig', coach: ['Erfunden.'] } }));
  const viertes = holenMit({ auswertungen: fertig, plan });
  await viertes.holen.versuchen();
  assert.deepEqual(viertes.nachbau.aufrufe, []);
  assert.deepEqual(viertes.genutzt, []);
});

test('Kriterium 4: nie überschreiben, wenn schon ein Dokument da ist (zweites Gerät)', async () => {
  const fremd = { schema: 1, datum: HEUTE, einheitId: 'erfunden-locker', dauerSek: 100, quelle: 'garmin', erfunden: 'anderes Gerät' };
  const t = holenMit();
  // Das andere Gerät speichert, nachdem die Auswertungen geladen sind, aber vor dem Schreiben hier
  t.nachbau.gespeichert.set(SCHLUESSEL, fremd);
  await t.holen.versuchen();
  assert.equal(t.nachbau.aufrufe.some((a) => a.startsWith('set')), false);
  assert.equal(t.nachbau.gespeichert.get(SCHLUESSEL), fremd);
  assert.deepEqual(t.dazu, [{ schluessel: SCHLUESSEL, daten: fremd }], 'das Dokument des anderen Geräts erscheint');
});

test('Kriterium 4: ohne sichere Antwort vor dem Schreiben wird nichts geschrieben', async () => {
  for (const vorher of [
    { exists: false, metadata: { fromCache: true } },
    { metadata: { fromCache: false } },
    null,
  ]) {
    const t = holenMit();
    const echtesUse = t.nachbau.claude.use;
    let gesetzt = 0;
    t.nachbau.claude.use = async (name) => (name === 'db'
      ? { doc: () => ({ get: async () => vorher, set: async () => { gesetzt += 1; } }) }
      : echtesUse(name));
    await t.holen.versuchen();
    assert.equal(gesetzt, 0, JSON.stringify(vorher));
  }
  // Keine Antwort in 60 Sekunden: auch nicht
  const t = holenMit();
  const echtesUse = t.nachbau.claude.use;
  let gesetzt = 0;
  t.nachbau.claude.use = async (name) => (name === 'db'
    ? { doc: () => ({ get: () => new Promise(() => {}), set: async () => { gesetzt += 1; } }) }
    : echtesUse(name));
  const fertig = t.holen.versuchen();
  await warten();
  t.uhr.vorspulen(FRIST_MS);
  await fertig;
  assert.equal(gesetzt, 0);
});

test('Kriterium 4: werden die Auswertungen noch geladen oder kam ein Fehler, gibt es keinen Aufruf', async () => {
  for (const auswertungen of [{ zustand: 'laden' }, { zustand: 'fehler' }, null, { zustand: 'da' }]) {
    const t = holenMit({ lage: { auswertungen } });
    await t.holen.versuchen();
    assert.deepEqual(t.genutzt, [], JSON.stringify(auswertungen));
    assert.deepEqual(t.meldungen, []);
  }
  for (const plan of [{ zustand: 'laden' }, { zustand: 'fehlt' }, null]) {
    const t = holenMit({ lage: { plan } });
    await t.holen.versuchen();
    assert.deepEqual(t.genutzt, [], JSON.stringify(plan));
  }
});

const lauf = (nummer, datum, start, dauer) => ({
  activityId: 30000000000 + nummer, activityType: 'RUNNING', local_date: datum, startTimeInSeconds: start, durationInSeconds: dauer,
});
const MONTAG = '2026-12-28';

test('Kriterium 8: höchstens 4 Trainings pro Öffnen, nur ganze Tage, das neueste zuerst, nie zwei Aufrufe gleichzeitig', async () => {
  // Erfunden: heute drei Läufe, am Montag drei. 3 + 3 wären mehr als 4: zuerst nur der ganze heutige Tag.
  const activities = [
    lauf(1, MONTAG, 100, 4500), lauf(2, MONTAG, 200, 600), lauf(3, MONTAG, 300, 700),
    lauf(4, HEUTE, 900000, 2700), lauf(5, HEUTE, 903000, 600), lauf(6, HEUTE, 904000, 900),
  ];
  const t = holenMit({ antworten: { liste: { activities } } });
  await t.holen.versuchen();
  const details = () => t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.detail).length;
  assert.equal(details(), 3);
  assert.equal(t.gleichzeitig(), 1);
  assert.deepEqual([...t.nachbau.gespeichert.keys()], [SCHLUESSEL]);
  assert.equal(t.nachbau.gespeichert.get(SCHLUESSEL).quelleId, '30000000004', 'der Lauf mit der passenden Dauer');
  // Beim nächsten Mal der Montag, wieder ganz
  t.uhr.vorspulen(NEU_HOLEN_NACH_MS);
  await t.holen.versuchen();
  assert.equal(details(), 6);
  assert.ok(details() <= 2 * HOECHSTENS_TRAININGS);
  assert.equal(t.gleichzeitig(), 1);
});

test('Spaziergänge und Wanderungen zählen nicht zu den 4 Trainings und werden nie einzeln abgefragt', async () => {
  // Erfunden: heute ein Lauf und fünf Spaziergänge oder Wanderungen. Ohne sie zu zählen, ist der Tag nicht zu voll.
  const gehen = (nummer, typ) => ({
    activityId: 60000000000 + nummer, activityType: typ, local_date: HEUTE, startTimeInSeconds: 1000 + nummer, durationInSeconds: 1800,
  });
  const activities = [
    lauf(1, HEUTE, 500, 2700), gehen(1, 'WALKING'), gehen(2, 'HIKING'), gehen(3, 'casual_walking'), gehen(4, 'Hike'), gehen(5, 'WALKING'),
  ];
  const eingaben = [];
  const t = holenMit({ antworten: { liste: { activities } } });
  const echtesUse = t.nachbau.claude.use;
  t.nachbau.claude.use = async (name) => {
    const ns = await echtesUse(name);
    if (name !== 'mcp') return ns;
    return { callTool: (server, werkzeug, eingabe) => { eingaben.push({ werkzeug, eingabe }); return ns.callTool(server, werkzeug, eingabe); } };
  };
  await t.holen.versuchen();
  assert.deepEqual(eingaben.filter((e) => e.werkzeug === WERKZEUGE.detail).map((e) => e.eingabe.source_activity_id), ['30000000001']);
  assert.deepEqual([...t.nachbau.gespeichert.keys()], [SCHLUESSEL]);
});

test('Kriterium 8: ein Tag mit mehr als 4 Trainings wird nie angeschnitten, sondern ausgelassen', async () => {
  // Erfunden: der Hauptlauf am Morgen und vier kurze Läufe danach. Die vier neuesten allein hätten
  // einen kurzen Lauf zur Einheit gemacht, für immer.
  const activities = [lauf(1, HEUTE, 1000, 2700), ...[2, 3, 4, 5].map((n) => lauf(n, HEUTE, 1000 + n * 4000, 400))];
  const t = holenMit({ antworten: { liste: { activities } } });
  await t.holen.versuchen();
  assert.equal(t.nachbau.aufrufe.includes(WERKZEUGE.detail), false);
  assert.equal(t.nachbau.gespeichert.size, 0);
  t.uhr.vorspulen(NEU_HOLEN_NACH_MS);
  await t.holen.versuchen();
  assert.equal(t.nachbau.aufrufe.includes(WERKZEUGE.detail), false, 'auch nicht beim nächsten Mal');
});

test('Ausweichtraining ohne Feedback: ohne Ziel, denn was Can gemacht hat, ist nicht sicher', async () => {
  const plan = {
    schema: 1,
    einheiten: [{
      datum: HEUTE, id: 'erfunden-kurs', art: 'kurs', titel: 'Erfundener Kurs', dauerMin: 40,
      schritte: [{ dauerMin: 40, puls: { von: 150, bis: 170 } }],
      ausweich: { titel: 'Erfundenes Ausweichtraining', dauerMin: 40, schritte: [{ dauerMin: 40, puls: { von: 120, bis: 140 } }] },
    }],
  };
  const antworten = {
    liste: { activities: [{ activityId: 50000000001, activityType: 'HIIT', local_date: HEUTE, startTimeInSeconds: 1, durationInSeconds: 2400 }] },
    detail: { status: 'ok', activity: {} },
  };
  for (const lage of [{}, { rueckmeldungen: { zustand: 'laden' } }]) {
    const t = holenMit({ plan, antworten, lage });
    await t.holen.versuchen();
    const dokument = t.nachbau.gespeichert.get(`auswertung/${HEUTE}_erfunden-kurs`);
    assert.ok(dokument, JSON.stringify(lage));
    assert.equal('ziel' in dokument, false, JSON.stringify(lage));
  }
  // Feedback «nicht ausgewichen»: das Ziel des Kurses gilt
  const rueckmeldungen = [{
    schluessel: `rueckmeldung/${HEUTE}_erfunden-kurs`,
    daten: { schema: 1, datum: HEUTE, einheitId: 'erfunden-kurs', ausweich: false, anstrengung: 5 },
  }];
  const t = holenMit({ plan, antworten, rueckmeldungen });
  await t.holen.versuchen();
  assert.deepEqual(t.nachbau.gespeichert.get(`auswertung/${HEUTE}_erfunden-kurs`).ziel, { puls: { von: 150, bis: 170 } });
});

test('Kriterium 8: kein zweiter Durchgang, solange einer läuft; frühestens nach 5 Minuten wieder', async () => {
  const t = holenMit({ antworten: { liste: { activities: [] } } });
  const erster = t.holen.versuchen();
  const zweiter = t.holen.versuchen();
  await Promise.all([erster, zweiter]);
  assert.equal(t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.liste).length, 1);
  await t.holen.versuchen();
  assert.equal(t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.liste).length, 1, 'vor Ablauf der 5 Minuten nicht');
  t.uhr.vorspulen(NEU_HOLEN_NACH_MS);
  await t.holen.versuchen();
  assert.equal(t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.liste).length, 2);
  // «Nochmals versuchen» darf sofort holen
  await t.holen.versuchen({ sofort: true });
  assert.equal(t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.liste).length, 3);
});

test('Kriterium 8: hängt ein Aufruf nach der Frist noch, beginnt kein neuer Durchgang', async () => {
  const t = holenMit({ haengt: true });
  const fertig = t.holen.versuchen();
  await warten();
  t.uhr.vorspulen(FRIST_MS);
  await fertig;
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'fehler', grund: 'allgemein' });
  t.uhr.vorspulen(NEU_HOLEN_NACH_MS);
  // Nicht auf den Durchgang warten: Begänne er doch, hinge er an der Liste, die nie antwortet
  t.holen.versuchen({ sofort: true });
  await warten();
  assert.equal(t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.liste).length, 1);
});

test('Kriterium 9: nur die drei lesenden Werkzeuge von athletedata, mit den Eingaben der Spec', async () => {
  const eingaben = [];
  const t = holenMit();
  const echtesUse = t.nachbau.claude.use;
  t.nachbau.claude.use = async (name) => {
    const ns = await echtesUse(name);
    if (name !== 'mcp') return ns;
    return { callTool: (server, werkzeug, eingabe, optionen) => { eingaben.push({ server, werkzeug, eingabe, optionen }); return ns.callTool(server, werkzeug, eingabe); } };
  };
  await t.holen.versuchen();
  assert.ok(eingaben.every((e) => e.server === ATHLETEDATA && WERKZEUG_NAMEN.includes(e.werkzeug)));
  assert.deepEqual(eingaben[0].eingabe, { start_date: '2026-12-28', end_date: HEUTE, limit: 50 });
  // Nur der Lauf: Der Spaziergang wird nie einzeln abgefragt (Entscheid von Can)
  assert.deepEqual(eingaben.filter((e) => e.werkzeug === WERKZEUGE.detail).map((e) => e.eingabe), [
    { source_activity_id: '11111111111', source: 'garmin' },
  ]);
  assert.deepEqual(eingaben.find((e) => e.werkzeug === WERKZEUGE.verlauf).eingabe, {
    source_activity_id: '11111111111', source: 'garmin', channels: 'hr,velocity,lat,lng', sample_seconds: 10,
  });
  // Geschrieben wird nur mit set unter «auswertung/…», nie update oder delete
  assert.deepEqual(t.nachbau.aufrufe.filter((a) => a.startsWith('set')), [`set ${SCHLUESSEL}`]);
});

test('Kriterium 9: im Code stehen nur die drei Werkzeuge und kein Schreiben ausser set', () => {
  const code = readFileSync(new URL('../src/holen.js', import.meta.url), 'utf8');
  const werkzeuge = new Set(code.match(/'(garmin_[a-z_]+|get_[a-z_]+)'/g));
  assert.deepEqual([...werkzeuge].sort(), WERKZEUG_NAMEN.map((n) => `'${n}'`).sort());
  // Kein update, delete oder batch (add steht nur bei Set, nie beim Datenspeicher)
  assert.doesNotMatch(code, /\.(update|delete|batch)\s*\(/);
  assert.doesNotMatch(code, /collection\(/);
  assert.doesNotMatch(code, /['"`](plan|karten)\//);
  assert.equal(auswertungZumSchreiben(SCHLUESSEL), true);
  for (const falsch of ['plan/2026-12-28', 'karten/erfunden', 'auswertung/2026-13-01_x', 'auswertung/2026-12-31_A', 'auswertung/x']) {
    assert.equal(auswertungZumSchreiben(falsch), false, falsch);
  }
});

test('Kriterium 2: ein Krafttraining an einem Tag mit nur einem Lauf wird nicht gespeichert', async () => {
  const t = holenMit({
    antworten: {
      liste: { activities: [{ activityId: 40000000000, activityType: 'RUNNING', local_date: HEUTE, startTimeInSeconds: 1, durationInSeconds: 2700 }] },
      // Can hat die Art bei athletedata auf Kraft korrigiert: die Einzelansicht gewinnt
      detail: { status: 'ok', activity: { sportType: 'Strength' } },
    },
  });
  await t.holen.versuchen();
  assert.equal(t.nachbau.gespeichert.size, 0);
  assert.equal(t.nachbau.aufrufe.includes(WERKZEUGE.verlauf), false);
  // Bis zum Neuladen wird es nicht nochmals im Detail geholt
  t.uhr.vorspulen(NEU_HOLEN_NACH_MS);
  await t.holen.versuchen();
  assert.equal(t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.detail).length, 1);
});

test('Verlauf: «no_stream» speichert ohne Verlauf, «stream_unavailable» speichert nicht', async () => {
  const ohne = holenMit({ antworten: { verlauf: { status: 'no_stream' } } });
  await ohne.holen.versuchen();
  const dokument = ohne.nachbau.gespeichert.get(SCHLUESSEL);
  assert.ok(dokument);
  assert.equal('verlauf' in dokument || 'strecke' in dokument, false);
  const weg = holenMit({ antworten: { verlauf: { status: 'stream_unavailable' } } });
  await weg.holen.versuchen();
  assert.equal(weg.nachbau.gespeichert.size, 0);
  assert.deepEqual(weg.meldungen, [{ zustand: 'fehler', grund: 'allgemein' }]);
});

test('Noch nicht bei Garmin angekommen ist kein Fehler', async () => {
  const t = holenMit({ antworten: { liste: { activities: [] } } });
  await t.holen.versuchen();
  assert.deepEqual(t.meldungen, [{ zustand: 'still' }]);
  assert.equal(t.nachbau.gespeichert.size, 0);
});

test('Fix: antwortet die Liste mit einem Satz statt JSON, heisst das «keine Trainings», ohne Fehler', async () => {
  for (const satz of ['Erfunden: Im Zeitraum gibt es kein Training.', 'Ganz anders formuliert, auch erfunden']) {
    const t = holenMit({ antworten: { liste: satz } });
    await t.holen.versuchen();
    assert.deepEqual(t.meldungen, [{ zustand: 'still' }], satz);
    assert.deepEqual(t.nachbau.aufrufe, [WERKZEUGE.liste], 'keine Einzelansicht, kein Verlauf, kein Speichern');
    assert.equal(t.nachbau.gespeichert.size, 0);
  }
});

test('Fix: fehlt payload, ist es ein Objekt ohne activities oder kaputtes JSON, bleibt es ein Fehler', async () => {
  for (const liste of [() => undefined, () => null, { status: 'ok' }, '{"activities": [', '', 'Erfunden: Verbinde Garmin unter https://erfunden.example/verbinden']) {
    const t = holenMit({ antworten: { liste } });
    await t.holen.versuchen();
    assert.deepEqual(t.meldungen, [{ zustand: 'fehler', grund: 'allgemein' }], JSON.stringify(liste));
    assert.equal(t.nachbau.gespeichert.size, 0);
  }
});

test('Fix: ist die Einzelansicht Text, null oder nicht «ok», wird nichts gespeichert; beim nächsten Mal wieder versucht', async () => {
  for (const kaputt of ['Erfunden: Keine Einzelansicht.', () => null, { status: 'error', activity: {} }, { activity: {} }]) {
    let versuch = 0;
    const gut = garminNachbauErstellen(HEUTE).claude;
    let gutesDetail;
    {
      const mcp = await gut.use('mcp');
      gutesDetail = (await mcp.callTool('athletedata', WERKZEUGE.detail, {})).payload;
    }
    const t = holenMit({
      antworten: {
        detail: () => {
          versuch += 1;
          if (versuch > 1) return gutesDetail;
          return typeof kaputt === 'function' ? kaputt() : JSON.parse(JSON.stringify(kaputt));
        },
      },
    });
    await t.holen.versuchen();
    assert.equal(t.nachbau.gespeichert.size, 0, JSON.stringify(kaputt));
    assert.ok(!t.nachbau.aufrufe.includes(WERKZEUGE.verlauf), 'kein Verlauf');
    assert.deepEqual(t.meldungen, [{ zustand: 'fehler', grund: 'allgemein' }]);
    // Beim nächsten Mal (nach 5 Minuten) wird dasselbe Training wieder versucht und gespeichert, mit Zonen
    t.uhr.vorspulen(NEU_HOLEN_NACH_MS);
    await t.holen.versuchen();
    assert.deepEqual([...t.nachbau.gespeichert.keys()], [SCHLUESSEL], JSON.stringify(kaputt));
    assert.equal(t.nachbau.gespeichert.get(SCHLUESSEL).zonen.length, 5);
  }
});

test('Fix: retryable → genau einmal wiederholen, nach retryAfterMs, sonst 2 s, höchstens 10 s', async () => {
  for (const [fehler, wartenMs] of [
    [{ code: 'rate_limited', retryable: true, retryAfterMs: 3000 }, 3000],
    [{ code: 'upstream_error', retryable: true }, 2000],
    [{ code: 'upstream_error', retryable: true, retryAfterMs: 'bald' }, 2000],
    [{ code: 'rate_limited', retryable: true, retryAfterMs: 60000 }, 10000],
  ]) {
    let versuche = 0;
    const t = holenMit({
      antworten: {
        liste: () => {
          versuche += 1;
          if (versuche === 1) throw { ...fehler, message: 'erfunden' };
          return { activities: [] };
        },
      },
    });
    const fertig = t.holen.versuchen();
    await warten();
    assert.equal(versuche, 1, JSON.stringify(fehler));
    t.uhr.vorspulen(wartenMs - 1);
    await warten();
    assert.equal(versuche, 1, 'noch nicht wiederholt');
    t.uhr.vorspulen(1);
    await warten();
    await fertig;
    assert.equal(versuche, 2, 'genau einmal wiederholt');
    assert.deepEqual(t.meldungen.filter((m) => m.zustand !== 'holt'), [{ zustand: 'still' }]);
  }
});

test('wiederholenNachMs: retryAfterMs ab 0, sonst 2 s, nie mehr als 10 s', () => {
  assert.equal(wiederholenNachMs({ retryAfterMs: 0 }), 0);
  assert.equal(wiederholenNachMs({ retryAfterMs: 4500 }), 4500);
  assert.equal(wiederholenNachMs({ retryAfterMs: 10001 }), WIEDERHOLEN_HOECHSTENS_MS);
  for (const falsch of [-1, Number.NaN, Infinity, '3000', null, undefined]) assert.equal(wiederholenNachMs({ retryAfterMs: falsch }), WIEDERHOLEN_MS);
  assert.equal(wiederholenNachMs(null), WIEDERHOLEN_MS);
});

test('Fix: scheitert auch die Wiederholung, oder ist der Fehler nicht retryable, nie ein weiterer Versuch', async () => {
  for (const [fehler, erwartet] of [
    [{ code: 'rate_limited', retryable: true, retryAfterMs: 0 }, 2],
    [{ code: 'tool_error', retryable: false }, 1],
    [{ code: 'tool_error', retryable: 'true' }, 1],
    [{ code: 'tool_error' }, 1],
  ]) {
    let versuche = 0;
    const t = holenMit({ antworten: { liste: () => { versuche += 1; throw { ...fehler, message: 'erfunden' }; } } });
    const fertig = t.holen.versuchen();
    for (let i = 0; i < 5; i += 1) {
      await warten();
      t.uhr.vorspulen(10000);
    }
    await fertig;
    assert.equal(versuche, erwartet, JSON.stringify(fehler));
    assert.deepEqual(t.meldungen.at(-1), { zustand: 'fehler', grund: 'allgemein' });
  }
});

test('Kriterium 7: der Grund des Fehlers kommt aus dem Code der Antwort', async () => {
  const faelle = {
    server_not_connected: 'verbindung', needs_reauth: 'verbindung', selection_required: 'verbindung',
    not_granted: 'erlaubnis', approval_required: 'erlaubnis', consent_required: 'erlaubnis', blocked_by_policy: 'erlaubnis',
    not_in_manifest: 'erlaubnis',
    tool_error: 'allgemein', rate_limited: 'allgemein', erfunden: 'allgemein',
  };
  for (const [code, grund] of Object.entries(faelle)) {
    assert.equal(fehlerGrund({ code, message: 'erfunden' }), grund, code);
    const t = holenMit({ antworten: { liste: () => { throw { code, message: 'erfundene Meldung' }; } } });
    await t.holen.versuchen();
    assert.deepEqual(t.meldungen, [{ zustand: 'fehler', grund }], code);
  }
  // mcp ist null: nicht verbunden
  const ohne = holenMit({ mcp: false });
  await ohne.holen.versuchen();
  assert.deepEqual(ohne.meldungen, [{ zustand: 'fehler', grund: 'verbindung' }]);
  assert.equal(fehlerGrund(null), 'allgemein');
});

test('Kriterium 7: der Fehler steht nur, wenn heute oder gestern eine Einheit ohne Auswertung ist', async () => {
  // Nur am Montag fehlt eine Auswertung: still
  const plan = { schema: 1, einheiten: [{ datum: '2026-12-28', id: 'erfunden-montag', art: 'lauf', titel: 'x', dauerMin: 45 }] };
  const t = holenMit({ plan, antworten: { liste: () => { throw { code: 'tool_error' }; } } });
  await t.holen.versuchen();
  assert.deepEqual(t.meldungen, [{ zustand: 'still' }]);
});

test('Dauert das Holen länger als eine Sekunde, meldet es «holt»; mit «sofort» gleich', async () => {
  const t = holenMit({ haengt: true });
  const fertig = t.holen.versuchen();
  await warten();
  assert.deepEqual(t.meldungen, []);
  t.uhr.vorspulen(HOLT_MELDEN_NACH_MS);
  assert.deepEqual(t.meldungen, [{ zustand: 'holt' }]);
  t.uhr.vorspulen(FRIST_MS);
  await fertig;
  const sofort = holenMit();
  await sofort.holen.versuchen({ sofort: true });
  assert.deepEqual(sofort.meldungen, [{ zustand: 'holt' }, { zustand: 'still' }]);
});

test('Ausweichtraining laut Feedback: Titel und Ziel vom Ausweichtraining', async () => {
  const plan = {
    schema: 1,
    einheiten: [{
      datum: HEUTE, id: 'erfunden-kurs', art: 'kurs', titel: 'Erfundener Kurs', dauerMin: 60,
      ausweich: { titel: 'Erfundenes Ausweichtraining', dauerMin: 40, schritte: [{ dauerMin: 40, puls: { von: 120, bis: 140 } }] },
    }],
  };
  const rueckmeldungen = [{
    schluessel: `rueckmeldung/${HEUTE}_erfunden-kurs`,
    daten: { schema: 1, datum: HEUTE, einheitId: 'erfunden-kurs', ausweich: true, anstrengung: 5 },
  }];
  const t = holenMit({
    plan,
    rueckmeldungen,
    antworten: {
      liste: { activities: [{ activityId: 50000000000, activityType: 'HIIT', local_date: HEUTE, startTimeInSeconds: 1, durationInSeconds: 2400 }] },
      detail: { status: 'ok', activity: {} },
    },
  });
  await t.holen.versuchen();
  const dokument = t.nachbau.gespeichert.get(`auswertung/${HEUTE}_erfunden-kurs`);
  assert.equal(dokument.titel, 'Erfundenes Ausweichtraining');
  assert.deepEqual(dokument.ziel, { puls: { von: 120, bis: 140 } });
  assert.equal(dokument.art, 'kurs');
});

test('Kriterium 10: nie ein Wert, ein Ort oder eine Fehlermeldung aus einer Antwort in der Konsole', async (k) => {
  const konsole = [];
  for (const art of ['log', 'info', 'warn', 'error', 'debug']) k.mock.method(console, art, (...werte) => konsole.push(werte));
  const gut = holenMit();
  await gut.holen.versuchen();
  const kaputt = holenMit({ antworten: { liste: () => { throw { code: 'tool_error', message: 'Musterstadt 135 bpm' }; } } });
  await kaputt.holen.versuchen();
  // Wirft die Seite beim Melden, kommt nur ein fester Satz
  const t = holenMit();
  const holen = holenErstellen({
    claude: t.nachbau.claude,
    zeitgeber: t.uhr.zeitgeber,
    jetzt: t.uhr.jetzt,
    lage: () => ({ heuteIso: HEUTE, plan: { zustand: 'da', daten: testdatenErstellen(HEUTE).plan }, auswertungen: { zustand: 'da', daten: [] } }),
    dazu: () => { throw new Error('Musterstadt'); },
    melden: () => { throw new Error('erfundener Inhalt 135'); },
  });
  await holen.versuchen();
  const text = JSON.stringify(konsole);
  for (const verboten of ['Musterstadt', '135', '11111111111', 'bpm', 'tool_error']) assert.equal(text.includes(verboten), false, verboten);
  assert.ok(konsole.every((werte) => werte.length === 1 && /^CanDo: /.test(werte[0])));
});

// Fix zu 8-3: Rückmeldungen, die während eines Durchgangs ankommen, gelten noch im selben Durchgang
// oder gleich danach. Alles erfunden.
const GUTER_COACH = { absaetze: ['Erfunden: Du bist 46 min ruhig gelaufen, im Schnitt mit 134 bpm.'] };
const DA_LEER = Object.freeze({ zustand: 'da', daten: [] });

test('Fix 8-3: kommen die Rückmeldungen während des Holens, fragt derselbe Durchgang den Coach', async () => {
  const lage = { rueckmeldungen: { zustand: 'laden' } };
  const liste = garminNachbauErstellen(HEUTE).claude;
  const listeAntwort = JSON.parse(JSON.stringify((await (await liste.use('mcp')).callTool('athletedata', WERKZEUGE.liste, {})).payload));
  const t = holenMit({
    lage,
    coach: { antwort: GUTER_COACH },
    antworten: { liste: () => { lage.rueckmeldungen = DA_LEER; return listeAntwort; } },
  });
  await t.holen.versuchen();
  assert.equal(t.nachbau.fragen.length, 1);
  assert.equal(t.nachbau.gespeichert.get(SCHLUESSEL).coachStand, 'fertig');
});

test('Fix 8-3: Ausweichtraining, das Feedback kommt während des Holens → das Ziel vom Ausweichtraining', async () => {
  const plan = {
    schema: 1,
    einheiten: [{
      datum: HEUTE, id: 'erfunden-kurs', art: 'kurs', titel: 'Erfundener Kurs', dauerMin: 60,
      ausweich: { titel: 'Erfundenes Ausweichtraining', dauerMin: 40, schritte: [{ dauerMin: 40, puls: { von: 120, bis: 140 } }] },
    }],
  };
  const feedback = {
    zustand: 'da',
    daten: [{
      schluessel: `rueckmeldung/${HEUTE}_erfunden-kurs`,
      daten: { schema: 1, datum: HEUTE, einheitId: 'erfunden-kurs', ausweich: true, anstrengung: 5 },
    }],
  };
  const lage = { rueckmeldungen: { zustand: 'laden' } };
  const t = holenMit({
    plan,
    lage,
    antworten: {
      liste: () => {
        lage.rueckmeldungen = feedback;
        return { activities: [{ activityId: 50000000002, activityType: 'HIIT', local_date: HEUTE, startTimeInSeconds: 1, durationInSeconds: 2400 }] };
      },
      detail: { status: 'ok', activity: {} },
    },
  });
  await t.holen.versuchen();
  const dokument = t.nachbau.gespeichert.get(`auswertung/${HEUTE}_erfunden-kurs`);
  assert.equal(dokument.titel, 'Erfundenes Ausweichtraining');
  assert.deepEqual(dokument.ziel, { puls: { von: 120, bis: 140 } });
});

test('Fix 8-3: kommen die Rückmeldungen erst am Schluss, fragt die App gleich danach, einmal, ohne neues Holen', async () => {
  let bereit = false;
  let t = null;
  const lage = {
    // Die Rückmeldungen kommen genau nach dem letzten Blick des Durchgangs: Die Seite ruft versuchen()
    get rueckmeldungen() {
      if (bereit) return DA_LEER;
      if (t?.meldungen.some((m) => m.zustand === 'still')) {
        bereit = true;
        queueMicrotask(() => { t.holen.versuchen(); });
      }
      return { zustand: 'laden' };
    },
  };
  t = holenMit({ lage, coach: { antwort: GUTER_COACH } });
  await t.holen.versuchen();
  await warten();
  await warten();
  assert.ok(bereit, 'die Rückmeldungen sind während des Durchgangs gekommen');
  assert.equal(t.nachbau.fragen.length, 1);
  assert.equal(t.nachbau.aufrufe.filter((a) => a === WERKZEUGE.liste).length, 1, 'kein zweites Holen');
  assert.ok(t.gleichzeitig() <= 1, 'nie zwei Aufrufe gleichzeitig');
  // Keine Schleife: Ohne neuen Anstoss passiert nichts mehr
  const vorher = t.nachbau.aufrufe.length;
  await warten();
  await warten();
  assert.equal(t.nachbau.aufrufe.length, vorher);
});

test('Fix 8-3: wechselt während des Holens die Woche, gilt für Speichern und Coach weiter der Stand des alten Tages', async () => {
  const lage = {};
  const listeAntwort = JSON.parse(JSON.stringify((await (await garminNachbauErstellen(HEUTE).claude.use('mcp')).callTool('athletedata', WERKZEUGE.liste, {})).payload));
  const t = holenMit({
    lage,
    coach: { antwort: GUTER_COACH },
    antworten: {
      liste: () => {
        // Neue Woche: Plan und Auswertungen sind noch nicht geladen, die Rückmeldungen schon
        Object.assign(lage, { heuteIso: '2027-01-04', plan: null, auswertungen: null, rueckmeldungen: DA_LEER });
        return listeAntwort;
      },
    },
  });
  await t.holen.versuchen();
  assert.deepEqual([...t.nachbau.gespeichert.keys()], [SCHLUESSEL]);
  assert.equal(t.nachbau.gespeichert.get(SCHLUESSEL).datum, HEUTE);
  // Nicht vermischt: Der Coach bekommt den Plan und den Tag, zu denen die Auswertung gehört
  assert.equal(t.nachbau.fragen.length, 1);
  assert.equal(t.nachbau.gespeichert.get(SCHLUESSEL).coachStand, 'fertig');
  assert.ok(t.gleichzeitig() <= 1);
});
