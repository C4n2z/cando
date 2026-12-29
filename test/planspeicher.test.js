// Tests für das Laden des Plans aus dem Datenspeicher (Spec 004, Abschnitt 1).
// claude.use("db") ist nachgebaut, die Uhr wird von Hand vorgespult.
// Alle Daten sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUFFRISCHEN_NACH_MS, WARTEZEIT_MS, planLaderErstellen, planLesen,
} from '../src/planspeicher.js';

const WOCHE = 'plan/2026-12-28';
const NAECHSTE_WOCHE = 'plan/2027-01-04';
const ERFUNDENER_PLAN = Object.freeze({ schema: 1, montag: '2026-12-28', einheiten: Object.freeze([]) });

/** Wartet, bis alle offenen Versprechen (Promises) erledigt sind. */
const warten = () => new Promise((fertig) => { setImmediate(fertig); });

/** Versprechen, das der Test selbst erfüllt oder scheitern lässt. */
function offenesVersprechen() {
  let erfuellen;
  let scheitern;
  const versprechen = new Promise((ja, nein) => { erfuellen = ja; scheitern = nein; });
  return { versprechen, erfuellen, scheitern };
}

/** Uhr, die nur läuft, wenn der Test vorspult. */
function uhrNachbauen() {
  let jetzt = 0;
  let nummer = 0;
  const uhren = new Map();
  return {
    setTimeout(funktion, ms) {
      nummer += 1;
      uhren.set(nummer, { funktion, bis: jetzt + ms });
      return nummer;
    },
    clearTimeout(id) {
      uhren.delete(id);
    },
    vorspulen(ms) {
      jetzt += ms;
      for (const [id, uhr] of [...uhren]) {
        if (uhr.bis <= jetzt) {
          uhren.delete(id);
          uhr.funktion();
        }
      }
    },
    get offen() {
      return uhren.size;
    },
  };
}

// Nur diese Zugriffe sind Lesen. «then» fragt JavaScript beim await selbst ab.
const ERLAUBT = /^(use\(db\)|db\.doc|db\.then|doc\(plan\/\d{4}-\d{2}-\d{2}\)\.(get|then))$/;

/**
 * Nachgebautes claude mit Datenspeicher. Jeder Zugriff wird aufgeschrieben.
 * Schreib-Funktionen gibt es, damit ein Aufruf auffällt: Sie werfen.
 * «antwort(schluessel)» liefert, was get() zurückgibt.
 * «speicher» ist, was claude.use("db") liefert, zum Beispiel null.
 */
function claudeNachbauen(antwort, { speicher } = {}) {
  const zugriffe = [];
  const schreiben = (name) => () => {
    zugriffe.push(`SCHREIBEN ${name}`);
    throw new Error(`Die App darf nicht schreiben (${name})`);
  };
  const beobachten = (ziel, name) => new Proxy(ziel, {
    get(z, feld) {
      zugriffe.push(`${name}.${String(feld)}`);
      return Reflect.get(z, feld);
    },
    set(_z, feld) {
      zugriffe.push(`SCHREIBEN ${name}.${String(feld)}=`);
      return false;
    },
    defineProperty(_z, feld) {
      zugriffe.push(`SCHREIBEN defineProperty ${name}.${String(feld)}`);
      return false;
    },
    deleteProperty(_z, feld) {
      zugriffe.push(`SCHREIBEN delete ${name}.${String(feld)}`);
      return false;
    },
  });
  const schreibFunktionen = (name) => Object.fromEntries(
    ['set', 'update', 'delete', 'add', 'batch', 'runTransaction', 'collection']
      .map((f) => [f, schreiben(`${name}.${f}`)]),
  );
  const db = beobachten({
    ...schreibFunktionen('db'),
    doc: (schluessel) => beobachten({ ...schreibFunktionen(`doc(${schluessel})`), get: () => antwort(schluessel) }, `doc(${schluessel})`),
  }, 'db');
  const claude = {
    use: async (name) => {
      zugriffe.push(`use(${name})`);
      return speicher === undefined ? db : speicher;
    },
  };
  return { claude, zugriffe };
}

/** Schnappschuss wie im Datenspeicher: «exists» ist ein Wahrheitswert, data() ist eingefroren. */
const schnappschuss = (daten) => Object.freeze({ exists: daten !== null, data: () => daten ?? undefined });

/** Lader mit nachgebauter Uhr. Gibt die Meldungen als Liste der Zustände zurück. */
function laderMit(lesen) {
  const uhr = uhrNachbauen();
  const meldungen = [];
  const lader = planLaderErstellen({ lesen, melden: (m) => meldungen.push(m), zeitgeber: uhr });
  return { lader, uhr, meldungen, zustaende: () => meldungen.map((m) => m.zustand) };
}

/** Prüft, dass nur gelesen wurde. */
function nurGelesen(zugriffe) {
  assert.ok(zugriffe.length > 0, 'Es wurde gar nicht gelesen');
  for (const zugriff of zugriffe) assert.match(zugriff, ERLAUBT, `Unerlaubter Zugriff: ${zugriff}`);
}

test('planLesen: Plan da gibt die eingefrorenen Daten unverändert zurück', async () => {
  const { claude, zugriffe } = claudeNachbauen(async () => schnappschuss(ERFUNDENER_PLAN));
  const ergebnis = await planLesen(claude, WOCHE);
  assert.equal(ergebnis.zustand, 'da');
  assert.equal(ergebnis.daten, ERFUNDENER_PLAN);
  assert.ok(Object.isFrozen(ergebnis.daten));
  assert.ok(zugriffe.includes(`doc(${WOCHE}).get`), 'liest genau das Dokument der Woche');
  nurGelesen(zugriffe);
});

test('planLesen: Plan fehlt, auch wenn «exists» kein Wahrheitswert ist', async () => {
  const { claude } = claudeNachbauen(async () => schnappschuss(null));
  assert.deepEqual(await planLesen(claude, WOCHE), { zustand: 'fehlt' });

  // «exists» ist keine Funktion. Wäre es eine, gilt das Dokument nicht als da.
  const komisch = claudeNachbauen(async () => ({ exists: () => true, data: () => ERFUNDENER_PLAN }));
  assert.deepEqual(await planLesen(komisch.claude, WOCHE), { zustand: 'fehlt' });
  const leer = claudeNachbauen(async () => null);
  assert.deepEqual(await planLesen(leer.claude, WOCHE), { zustand: 'fehlt' });
});

test('planLesen: null von claude.use("db") und fehlendes claude werfen', async () => {
  const { claude, zugriffe } = claudeNachbauen(async () => schnappschuss(ERFUNDENER_PLAN), { speicher: null });
  await assert.rejects(planLesen(claude, WOCHE), /Keine Verbindung/);
  assert.deepEqual(zugriffe, ['use(db)']);
  await assert.rejects(planLesen(undefined, WOCHE), /Kein Datenspeicher/);
  await assert.rejects(planLesen({}, WOCHE), /Kein Datenspeicher/);
});

test('planLesen: ein Fehler beim Lesen wird weitergegeben', async () => {
  const { claude } = claudeNachbauen(async () => { throw new Error('erfundener Fehler'); });
  await assert.rejects(planLesen(claude, WOCHE), /erfundener Fehler/);
});

test('Lader: Plan da → erst «laden», dann der Plan, die Uhr ist gestoppt', async () => {
  const { claude } = claudeNachbauen(async () => schnappschuss(ERFUNDENER_PLAN));
  const { lader, uhr, meldungen, zustaende } = laderMit((s) => planLesen(claude, s));
  assert.equal(lader.laden(WOCHE), true);
  assert.deepEqual(zustaende(), ['laden'], '«laden» kommt sofort, noch vor der Antwort');
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'da']);
  assert.equal(meldungen[1].daten, ERFUNDENER_PLAN);
  assert.equal(meldungen[1].schluessel, WOCHE);
  assert.equal(uhr.offen, 0);
  uhr.vorspulen(WARTEZEIT_MS);
  assert.deepEqual(zustaende(), ['laden', 'da'], 'kein Fehler nach der Antwort');
});

test('Lader: Plan fehlt → «fehlt»', async () => {
  const { claude } = claudeNachbauen(async () => schnappschuss(null));
  const { lader, uhr, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'fehlt']);
  assert.equal(uhr.offen, 0);
});

test('Lader: null von claude.use("db") → «fehler»', async () => {
  const { claude } = claudeNachbauen(async () => schnappschuss(ERFUNDENER_PLAN), { speicher: null });
  const { lader, uhr, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'fehler']);
  assert.equal(uhr.offen, 0);
  uhr.vorspulen(WARTEZEIT_MS);
  assert.deepEqual(zustaende(), ['laden', 'fehler'], 'nur ein Fehler');
});

test('Lader: Fehler beim Lesen → «fehler», auch wenn lesen sofort wirft', async () => {
  const { claude } = claudeNachbauen(async () => { throw new Error('erfundener Fehler'); });
  const scheitert = laderMit((s) => planLesen(claude, s));
  scheitert.lader.laden(WOCHE);
  await warten();
  assert.deepEqual(scheitert.zustaende(), ['laden', 'fehler']);

  const wirft = laderMit(() => { throw new Error('erfundener Fehler'); });
  wirft.lader.laden(WOCHE);
  await warten();
  assert.deepEqual(wirft.zustaende(), ['laden', 'fehler']);
});

test('Lader: keine Antwort in 10 Sekunden → «fehler», die späte Antwort zeigt dann doch den Plan', async () => {
  const antwort = offenesVersprechen();
  const { claude, zugriffe } = claudeNachbauen(() => antwort.versprechen);
  const { lader, uhr, meldungen, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  await warten();
  uhr.vorspulen(WARTEZEIT_MS - 1);
  assert.deepEqual(zustaende(), ['laden'], 'vor 10 Sekunden noch kein Fehler');
  uhr.vorspulen(1);
  assert.deepEqual(zustaende(), ['laden', 'fehler']);

  antwort.erfuellen(schnappschuss(ERFUNDENER_PLAN));
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'fehler', 'da']);
  assert.equal(meldungen[2].daten, ERFUNDENER_PLAN);
  nurGelesen(zugriffe);
});

test('Lader: auch claude.use("db") selbst darf hängen, nach 10 Sekunden kommt «fehler»', async () => {
  const speicher = offenesVersprechen();
  const claude = { use: () => speicher.versprechen };
  const { lader, uhr, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  uhr.vorspulen(WARTEZEIT_MS);
  assert.deepEqual(zustaende(), ['laden', 'fehler']);
  speicher.erfuellen(null); // kommt nach über 60 Sekunden doch noch: null
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'fehler'], 'der späte Fehler meldet nichts doppelt');
});

test('Lader: «Nochmals versuchen» lädt neu, alte Fehler und doppelte Antworten fallen weg', async () => {
  const antworten = [];
  const { claude, zugriffe } = claudeNachbauen(() => {
    const antwort = offenesVersprechen();
    antworten.push(antwort);
    return antwort.versprechen;
  });
  const { lader, uhr, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  await warten();
  uhr.vorspulen(WARTEZEIT_MS);
  assert.deepEqual(zustaende(), ['laden', 'fehler']);

  assert.equal(lader.laden(WOCHE), true, 'Knopf «Nochmals versuchen»');
  await warten();
  assert.equal(antworten.length, 2, 'es wird ein zweites Mal gelesen');
  antworten[0].scheitern(new Error('erfundener alter Fehler'));
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'fehler', 'laden'], 'der alte Fehler überschreibt den neuen Versuch nicht');

  antworten[1].erfuellen(schnappschuss(null));
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'fehler', 'laden', 'fehlt']);
  uhr.vorspulen(WARTEZEIT_MS);
  assert.deepEqual(zustaende(), ['laden', 'fehler', 'laden', 'fehlt'], 'die Uhr des zweiten Versuchs ist gestoppt');
  nurGelesen(zugriffe);
});

test('Lader: kommt die erste Antwort während des zweiten Versuchs, gilt sie, die zweite fällt weg', async () => {
  const antworten = [];
  const { claude } = claudeNachbauen(() => {
    const antwort = offenesVersprechen();
    antworten.push(antwort);
    return antwort.versprechen;
  });
  const { lader, uhr, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  await warten();
  uhr.vorspulen(WARTEZEIT_MS);
  lader.laden(WOCHE);
  await warten();
  antworten[0].erfuellen(schnappschuss(ERFUNDENER_PLAN));
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'fehler', 'laden', 'da']);
  assert.equal(uhr.offen, 0);
  antworten[1].erfuellen(schnappschuss(null));
  await warten();
  uhr.vorspulen(WARTEZEIT_MS);
  assert.deepEqual(zustaende(), ['laden', 'fehler', 'laden', 'da'], 'kein zweiter Neubau');
});

test('Lader: nach einer Antwort lädt dieselbe Woche nicht nochmals', async () => {
  let gelesen = 0;
  const { claude } = claudeNachbauen(async () => {
    gelesen += 1;
    return schnappschuss(ERFUNDENER_PLAN);
  });
  const { lader, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  await warten();
  assert.equal(lader.laden(WOCHE), false);
  await warten();
  assert.equal(gelesen, 1);
  assert.deepEqual(zustaende(), ['laden', 'da']);
});

test('Lader: neue Woche lädt ihren Plan, Antworten der alten Woche fallen weg', async () => {
  const antworten = new Map();
  const { claude, zugriffe } = claudeNachbauen((schluessel) => {
    const antwort = offenesVersprechen();
    antworten.set(schluessel, antwort);
    return antwort.versprechen;
  });
  const { lader, uhr, meldungen, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  await warten();
  lader.laden(NAECHSTE_WOCHE); // Seite über Mitternacht offen, neue Woche
  await warten();
  antworten.get(WOCHE).erfuellen(schnappschuss(ERFUNDENER_PLAN));
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'laden'], 'der Plan der alten Woche erscheint nicht');

  uhr.vorspulen(WARTEZEIT_MS);
  assert.deepEqual(zustaende(), ['laden', 'laden', 'fehler']);
  assert.equal(meldungen[2].schluessel, NAECHSTE_WOCHE);
  antworten.get(NAECHSTE_WOCHE).erfuellen(schnappschuss(null));
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'laden', 'fehler', 'fehlt']);
  assert.ok(zugriffe.includes(`doc(${NAECHSTE_WOCHE}).get`));
  nurGelesen(zugriffe);
});

test('Kriterium 3: in keinem Fall wird in den Datenspeicher geschrieben', async () => {
  const faelle = [
    async () => schnappschuss(ERFUNDENER_PLAN),
    async () => schnappschuss(null),
    async () => { throw new Error('erfundener Fehler'); },
    () => new Promise(() => {}),
  ];
  for (const antwort of faelle) {
    const { claude, zugriffe } = claudeNachbauen(antwort);
    const { lader, uhr } = laderMit((s) => planLesen(claude, s));
    lader.laden(WOCHE);
    await warten();
    uhr.vorspulen(WARTEZEIT_MS);
    lader.laden(WOCHE);
    lader.laden(NAECHSTE_WOCHE);
    await warten();
    nurGelesen(zugriffe);
    assert.ok(!zugriffe.some((z) => z.startsWith('SCHREIBEN')), zugriffe.join(', '));
  }
});

test('Kriterium 3: der Quelltext von planspeicher.js ruft keine Schreib-Funktion', async () => {
  const { readFileSync } = await import('node:fs');
  const code = readFileSync(new URL('../src/planspeicher.js', import.meta.url), 'utf8')
    .replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(code, /\.(set|update|delete|add|batch|runTransaction|collection|onSnapshot)\s*\(/);
});

test('planLesen: fehlt das Dokument nur im Zwischenspeicher, ist das ein Fehler', async () => {
  const ausZwischenspeicher = claudeNachbauen(async () => Object.freeze({
    exists: false, metadata: Object.freeze({ fromCache: true }), data: () => undefined,
  }));
  await assert.rejects(planLesen(ausZwischenspeicher.claude, WOCHE), /Zwischenspeicher/);

  // Vom Server bestätigt: Der Plan fehlt wirklich.
  const vomServer = claudeNachbauen(async () => Object.freeze({
    exists: false, metadata: Object.freeze({ fromCache: false }), data: () => undefined,
  }));
  assert.deepEqual(await planLesen(vomServer.claude, WOCHE), { zustand: 'fehlt' });

  // Ein Plan aus dem Zwischenspeicher wird gezeigt.
  const planAusZwischenspeicher = claudeNachbauen(async () => Object.freeze({
    exists: true, metadata: Object.freeze({ fromCache: true }), data: () => ERFUNDENER_PLAN,
  }));
  assert.deepEqual(await planLesen(planAusZwischenspeicher.claude, WOCHE), { zustand: 'da', daten: ERFUNDENER_PLAN });
});

test('Lader: fehlt das Dokument nur im Zwischenspeicher → «fehler» statt «fehlt»', async () => {
  const { claude } = claudeNachbauen(async () => ({ exists: false, metadata: { fromCache: true }, data: () => undefined }));
  const { lader, zustaende } = laderMit((s) => planLesen(claude, s));
  lader.laden(WOCHE);
  await warten();
  assert.deepEqual(zustaende(), ['laden', 'fehler']);
});

/** Lader mit nachgebauter Uhr und Zeit, die der Test vorstellt. «antworten» liefert der Reihe nach, was lesen gibt. */
function auffrischLader(antworten) {
  const uhr = uhrNachbauen();
  const meldungen = [];
  let jetzt = 1000;
  let aufrufe = 0;
  const lesen = async () => {
    const antwort = antworten[Math.min(aufrufe, antworten.length - 1)];
    aufrufe += 1;
    return typeof antwort === 'function' ? antwort() : antwort;
  };
  const lader = planLaderErstellen({ lesen, melden: (m) => meldungen.push(m), zeitgeber: uhr, zeit: () => jetzt });
  return {
    lader,
    uhr,
    meldungen,
    zustaende: () => meldungen.map((m) => m.zustand),
    vorstellen: (ms) => { jetzt += ms; },
    get aufrufe() { return aufrufe; },
  };
}

const ANDERER_PLAN = Object.freeze({ schema: 1, montag: '2026-12-28', stand: '2026-12-29', einheiten: Object.freeze([]) });
const da = (daten) => ({ zustand: 'da', daten });

test('Auffrischen: erst nach 5 Minuten, still, und ein neuer Plan ersetzt den alten', async () => {
  const t = auffrischLader([da(ERFUNDENER_PLAN), da(ANDERER_PLAN)]);
  t.lader.laden(WOCHE);
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da']);

  t.vorstellen(AUFFRISCHEN_NACH_MS);
  assert.equal(t.lader.auffrischen(WOCHE), false, 'genau 5 Minuten sind noch nicht älter');
  t.vorstellen(1);
  assert.equal(t.lader.auffrischen(WOCHE), true);
  assert.equal(t.lader.auffrischen(WOCHE), false, 'höchstens ein Neuladen gleichzeitig');
  assert.deepEqual(t.zustaende(), ['laden', 'da'], 'kein «laden» beim Auffrischen');
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da', 'da']);
  assert.equal(t.meldungen[2].daten, ANDERER_PLAN);
  assert.equal(t.meldungen[2].hintergrund, true);
  assert.equal(t.meldungen[2].schluessel, WOCHE);
  assert.equal(t.uhr.offen, 0);
  assert.equal(t.lader.auffrischen(WOCHE), false, 'die neue Antwort ist frisch');
});

test('Auffrischen: gleicher Inhalt meldet nichts, auch als neue Kopie', async () => {
  const kopie = () => Object.freeze(JSON.parse(JSON.stringify(ERFUNDENER_PLAN)));
  const t = auffrischLader([da(ERFUNDENER_PLAN), () => da(kopie())]);
  t.lader.laden(WOCHE);
  await warten();
  t.vorstellen(AUFFRISCHEN_NACH_MS + 1);
  assert.equal(t.lader.auffrischen(WOCHE), true);
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da']);
  assert.equal(t.aufrufe, 2);
  assert.equal(t.lader.auffrischen(WOCHE), false, 'die Zeit der Antwort ist neu');
});

test('Auffrischen: Fehler und Zeitlimit lassen den alten Plan stehen, später wird es wieder versucht', async () => {
  const haengt = offenesVersprechen();
  const t = auffrischLader([
    da(ERFUNDENER_PLAN),
    () => { throw new Error('erfundener Fehler'); },
    () => haengt.versprechen,
    da(ANDERER_PLAN),
  ]);
  t.lader.laden(WOCHE);
  await warten();
  t.vorstellen(AUFFRISCHEN_NACH_MS + 1);

  assert.equal(t.lader.auffrischen(WOCHE), true);
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da'], 'kein «fehler»');
  assert.equal(t.uhr.offen, 0);

  assert.equal(t.lader.auffrischen(WOCHE), true, 'nach dem Fehler gilt die alte Zeit weiter');
  t.uhr.vorspulen(WARTEZEIT_MS);
  assert.deepEqual(t.zustaende(), ['laden', 'da'], 'kein «fehler» nach dem Zeitlimit');
  haengt.erfuellen(da(ANDERER_PLAN));
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da'], 'die späte Antwort nach dem Zeitlimit fällt weg');

  assert.equal(t.lader.auffrischen(WOCHE), true, 'nach dem Zeitlimit ist wieder ein Versuch frei');
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da', 'da']);
});

test('Auffrischen: «fehlt» nach einem Plan lässt den Plan stehen, ein neuer Plan nach «fehlt» erscheint', async () => {
  const mitPlan = auffrischLader([da(ERFUNDENER_PLAN), { zustand: 'fehlt' }]);
  mitPlan.lader.laden(WOCHE);
  await warten();
  mitPlan.vorstellen(AUFFRISCHEN_NACH_MS + 1);
  mitPlan.lader.auffrischen(WOCHE);
  await warten();
  assert.deepEqual(mitPlan.zustaende(), ['laden', 'da']);

  const ohnePlan = auffrischLader([{ zustand: 'fehlt' }, { zustand: 'fehlt' }, da(ERFUNDENER_PLAN)]);
  ohnePlan.lader.laden(WOCHE);
  await warten();
  ohnePlan.vorstellen(AUFFRISCHEN_NACH_MS + 1);
  ohnePlan.lader.auffrischen(WOCHE);
  await warten();
  assert.deepEqual(ohnePlan.zustaende(), ['laden', 'fehlt'], 'noch immer kein Plan: nichts Neues');
  ohnePlan.vorstellen(AUFFRISCHEN_NACH_MS + 1);
  ohnePlan.lader.auffrischen(WOCHE);
  await warten();
  assert.deepEqual(ohnePlan.zustaende(), ['laden', 'fehlt', 'da']);
});

test('Auffrischen: nicht ohne Antwort, nicht für eine andere Woche, alte Woche fällt weg', async () => {
  const haengt = offenesVersprechen();
  const t = auffrischLader([() => { throw new Error('erfundener Fehler'); }, da(ERFUNDENER_PLAN), () => haengt.versprechen, da(ANDERER_PLAN)]);
  assert.equal(t.lader.auffrischen(WOCHE), false, 'noch nie geladen');
  t.lader.laden(WOCHE);
  await warten();
  t.vorstellen(AUFFRISCHEN_NACH_MS + 1);
  assert.equal(t.lader.auffrischen(WOCHE), false, 'bei «fehler» gibt es «Nochmals versuchen»');
  t.lader.laden(WOCHE);
  await warten();
  t.vorstellen(AUFFRISCHEN_NACH_MS + 1);
  assert.equal(t.lader.auffrischen(NAECHSTE_WOCHE), false, 'nur die Woche, die gilt');
  assert.equal(t.lader.auffrischen(WOCHE), true);
  t.lader.laden(NAECHSTE_WOCHE);
  haengt.erfuellen(da(ANDERER_PLAN));
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'fehler', 'laden', 'da', 'laden', 'da']);
  assert.equal(t.meldungen.at(-1).schluessel, NAECHSTE_WOCHE, 'die Antwort der alten Woche fällt weg');
});

test('Auffrischen: kommt inzwischen ein neuer Ladeversuch derselben Woche, fällt die Antwort weg', async () => {
  const haengt = offenesVersprechen();
  const neuLaden = offenesVersprechen();
  const t = auffrischLader([da(ERFUNDENER_PLAN), () => haengt.versprechen, da(ERFUNDENER_PLAN), () => neuLaden.versprechen]);
  t.lader.laden(WOCHE);
  await warten();
  t.vorstellen(AUFFRISCHEN_NACH_MS + 1);
  assert.equal(t.lader.auffrischen(WOCHE), true);
  t.lader.laden(NAECHSTE_WOCHE);
  await warten();
  t.lader.laden(WOCHE);
  haengt.erfuellen(da(ANDERER_PLAN));
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da', 'laden', 'da', 'laden'], 'die Antwort des Auffrischens gehört nicht zum neuen Versuch');
  neuLaden.erfuellen(da(ANDERER_PLAN));
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da', 'laden', 'da', 'laden', 'da'], 'genau eine Antwort pro Versuch');
  t.uhr.vorspulen(WARTEZEIT_MS);
  assert.equal(t.zustaende().at(-1), 'da', 'kein «fehler» nach dem Plan');
});

test('Auffrischen: Inhalt, der sich nicht als Text schreiben lässt, gilt immer als neu', async () => {
  const kreis = () => {
    const daten = { schema: 1, einheiten: [] };
    daten.selbst = daten; // erfunden: enthält sich selbst
    return daten;
  };
  const t = auffrischLader([() => da(kreis()), () => da(kreis())]);
  t.lader.laden(WOCHE);
  await warten();
  t.vorstellen(AUFFRISCHEN_NACH_MS + 1);
  t.lader.auffrischen(WOCHE);
  await warten();
  assert.deepEqual(t.zustaende(), ['laden', 'da', 'da']);
});
