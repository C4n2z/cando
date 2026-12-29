// Tests für Lesen und Schreiben der Rückmeldungen (Spec 006, Abschnitt 4).
// Datenspeicher und Uhr sind nachgebaut. Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  SPEICHERN_WARTEZEIT_MS, rueckmeldungSchreiben, rueckmeldungSpeichererErstellen, rueckmeldungenLesen,
  schluesselZumSchreiben,
} from '../src/rueckmeldungspeicher.js';

/** Wartet, bis alle offenen Versprechen (Promises) erledigt sind. */
const warten = () => new Promise((fertig) => { setImmediate(fertig); });

const erfunden = (datum, id) => ({ schema: 1, datum, einheitId: id, titel: 'Erfundene Einheit', anstrengung: 7 });
const dokSnap = (id, daten) => Object.freeze({ id, exists: true, data: () => daten, metadata: { fromCache: false } });

/** Nachgebauter Datenspeicher. Schreibt jeden Zugriff mit Pfad auf. */
function speicherErfinden({ docs = [], fromCache = false, abfrageFehler = null } = {}) {
  const zugriffe = [];
  const db = {
    collection: (pfad) => {
      const abfrage = {
        where: (feld, op, wert) => { zugriffe.push(`where ${pfad} ${feld} ${op} ${wert}`); return abfrage; },
        get: async () => {
          zugriffe.push(`get ${pfad}`);
          if (abfrageFehler) throw abfrageFehler;
          return { docs, size: docs.length, empty: docs.length === 0, metadata: { fromCache } };
        },
      };
      return abfrage;
    },
    doc: (pfad) => ({
      set: async () => { zugriffe.push(`set ${pfad}`); },
      update: async () => { zugriffe.push(`update ${pfad}`); },
      delete: async () => { zugriffe.push(`delete ${pfad}`); },
      get: async () => { zugriffe.push(`get ${pfad}`); return { exists: false }; },
    }),
  };
  const aufrufe = [];
  return { claude: { use: async (name) => { aufrufe.push(name); return db; } }, zugriffe, aufrufe };
}

test('Lesen: Abfrage in «rueckmeldung» ab 60 Tagen zurück, Schlüssel mit Sammlung', async () => {
  const a = erfunden('2026-12-22', 'erfunden-kraft');
  const b = erfunden('2026-11-10', 'erfunden-lauf');
  const { claude, zugriffe, aufrufe } = speicherErfinden({
    docs: [dokSnap('2026-12-22_erfunden-kraft', a), dokSnap('2026-11-10_erfunden-lauf', b)],
  });
  const ergebnis = await rueckmeldungenLesen(claude, '2026-12-29');
  assert.deepEqual(aufrufe, ['db']);
  assert.deepEqual(zugriffe, ['where rueckmeldung datum >= 2026-10-30', 'get rueckmeldung']);
  assert.deepEqual(ergebnis, {
    zustand: 'da',
    daten: [
      { schluessel: 'rueckmeldung/2026-12-22_erfunden-kraft', daten: a },
      { schluessel: 'rueckmeldung/2026-11-10_erfunden-lauf', daten: b },
    ],
  });
});

test('Lesen: über den Jahreswechsel, leer und bestätigt heisst «keine Rückmeldungen»', async () => {
  const { claude, zugriffe } = speicherErfinden();
  assert.deepEqual(await rueckmeldungenLesen(claude, '2027-01-02'), { zustand: 'da', daten: [] });
  assert.equal(zugriffe[0], 'where rueckmeldung datum >= 2026-11-03');
});

test('Lesen: leer nur aus dem Zwischenspeicher zählt als Fehler, mit Inhalt nicht', async () => {
  await assert.rejects(rueckmeldungenLesen(speicherErfinden({ fromCache: true }).claude, '2026-12-29'));
  const docs = [dokSnap('2026-12-22_erfunden-kraft', erfunden('2026-12-22', 'erfunden-kraft'))];
  const ergebnis = await rueckmeldungenLesen(speicherErfinden({ docs, fromCache: true }).claude, '2026-12-29');
  assert.equal(ergebnis.daten.length, 1);
});

test('Lesen: ohne claude, mit null, bei Fehler oder seltsamer Antwort wirft es', async () => {
  await assert.rejects(rueckmeldungenLesen(undefined, '2026-12-29'));
  await assert.rejects(rueckmeldungenLesen({ use: async () => null }, '2026-12-29'));
  await assert.rejects(rueckmeldungenLesen(speicherErfinden({ abfrageFehler: new Error('weg') }).claude, '2026-12-29'));
  const seltsam = { use: async () => ({ collection: () => ({ where: () => ({ get: async () => ({}) }) }) }) };
  await assert.rejects(rueckmeldungenLesen(seltsam, '2026-12-29'));
});

test('Lesen: Dokumente ohne exists oder ohne id fallen weg', async () => {
  const docs = [
    { id: 'x', exists: false, data: () => undefined },
    { exists: true, data: () => ({}) },
    dokSnap('2026-12-22_erfunden-kraft', erfunden('2026-12-22', 'erfunden-kraft')),
  ];
  const ergebnis = await rueckmeldungenLesen(speicherErfinden({ docs }).claude, '2026-12-29');
  assert.deepEqual(ergebnis.daten.map((e) => e.schluessel), ['rueckmeldung/2026-12-22_erfunden-kraft']);
});

test('Schreiben: nur set auf genau diesen Schlüssel', async () => {
  const { claude, zugriffe } = speicherErfinden();
  await rueckmeldungSchreiben(claude, 'rueckmeldung/2026-12-29_erfunden-kraft', erfunden('2026-12-29', 'erfunden-kraft'));
  assert.deepEqual(zugriffe, ['set rueckmeldung/2026-12-29_erfunden-kraft']);
});

test('Schreiben: andere Schlüssel werden abgelehnt, bevor claude.use gerufen wird', async () => {
  const falsch = [
    'plan/2026-12-28', 'rueckmeldung/2026-12-29', 'rueckmeldung/2026-12-29_Kraft', 'rueckmeldung/x/y',
    `rueckmeldung/2026-12-29_${'a'.repeat(41)}`, 'rueckmeldung/2026-02-30_erfunden', 'rueckmeldung/2026-12-29_a b',
    ' rueckmeldung/2026-12-29_erfunden', 'rueckmeldung/2026-12-29_erfunden/plan/x', undefined, 42,
  ];
  for (const schluessel of falsch) {
    const { claude, zugriffe, aufrufe } = speicherErfinden();
    await assert.rejects(rueckmeldungSchreiben(claude, schluessel, {}), String(schluessel));
    assert.deepEqual(aufrufe, [], String(schluessel));
    assert.deepEqual(zugriffe, [], String(schluessel));
  }
  assert.equal(schluesselZumSchreiben(`rueckmeldung/2026-12-29_${'a'.repeat(40)}`), true);
});

test('Schreiben: ohne Datenspeicher wirft es', async () => {
  await assert.rejects(rueckmeldungSchreiben(undefined, 'rueckmeldung/2026-12-29_erfunden', {}));
  await assert.rejects(rueckmeldungSchreiben({ use: async () => null }, 'rueckmeldung/2026-12-29_erfunden', {}));
});

/** Speicherer mit nachgebauter Uhr. Jeder Schreibversuch wartet, bis der Test ihn erledigt. */
function speichererErfinden(beimMelden = null) {
  const meldungen = [];
  const versuche = [];
  let nummer = 0;
  const uhren = new Map();
  const speicherer = rueckmeldungSpeichererErstellen({
    schreiben: (schluessel, dokument) => new Promise((gelingen, scheitern) => {
      versuche.push({ schluessel, dokument, gelingen, scheitern });
    }),
    melden: (m) => { meldungen.push(m); beimMelden?.(m, speicherer); },
    zeitgeber: {
      setTimeout: (f, ms) => { nummer += 1; uhren.set(nummer, { f, ms }); return nummer; },
      clearTimeout: (id) => { uhren.delete(id); },
    },
  });
  const zeitlimit = () => {
    for (const [id, uhr] of [...uhren]) {
      assert.equal(uhr.ms, SPEICHERN_WARTEZEIT_MS);
      uhren.delete(id);
      uhr.f();
    }
  };
  return { speicherer, meldungen, versuche, uhren, zeitlimit, zustaende: () => meldungen.map((m) => m.zustand) };
}

const S = 'rueckmeldung/2026-12-29_erfunden-kraft';
const dokument = (anstrengung, gespeichert = '2026-12-29T18:30:00.000Z') => ({ ...erfunden('2026-12-29', 'erfunden-kraft'), anstrengung, gespeichert });

test('Speichern: «speichert», dann «gespeichert» mit dem Dokument, Uhr gestoppt', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  assert.deepEqual(t.meldungen, [{ zustand: 'speichert', schluessel: S }]);
  await warten();
  assert.equal(t.versuche.length, 1);
  t.versuche[0].gelingen();
  await warten();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'gespeichert', schluessel: S, dokument: dokument(7) });
  assert.equal(t.uhren.size, 0);
});

test('Speichern: Fehler meldet «fehler» einmal, danach geht ein neuer Versuch', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.versuche[0].scheitern(new Error('weg'));
  await warten();
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler']);
  assert.equal(t.uhren.size, 0);
  t.speicherer.speichern(S, dokument(7));
  await warten();
  assert.equal(t.versuche.length, 2);
});

test('Speichern: 10 Sekunden ohne Antwort → «fehler»; späte Antwort → «gespeichert»', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.zeitlimit();
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler']);
  t.versuche[0].gelingen();
  await warten();
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler', 'gespeichert']);
  assert.deepEqual(t.meldungen.at(-1).dokument, dokument(7));
});

test('Speichern: hängt es und scheitert dann, kommt «fehler» nur einmal', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.zeitlimit();
  t.versuche[0].scheitern(new Error('weg'));
  await warten();
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler']);
});

test('Speichern: doppeltes Tippen schreibt einmal, auch mit anderem Zeitpunkt', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  t.speicherer.speichern(S, dokument(7, '2026-12-29T18:30:01.000Z'));
  await warten();
  assert.equal(t.versuche.length, 1, 'immer nur ein Schreibvorgang gleichzeitig');
  t.versuche[0].gelingen();
  await warten();
  await warten();
  assert.equal(t.versuche.length, 1);
  assert.equal(t.zustaende().at(-1), 'gespeichert');
  assert.equal(t.uhren.size, 0, 'die Uhr des übersprungenen zweiten Versuchs ist gestoppt');
});

test('Speichern: neuer Stand während eines hängenden Versuchs wird danach geschickt, nur der neueste', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.zeitlimit();
  t.speicherer.speichern(S, dokument(8));
  t.speicherer.speichern(S, dokument(9));
  await warten();
  assert.equal(t.versuche.length, 1, 'der zweite wartet auf den ersten');
  t.versuche[0].gelingen();
  await warten();
  assert.equal(t.versuche.length, 2);
  assert.equal(t.versuche[1].dokument.anstrengung, 9);
  assert.deepEqual(t.meldungen.find((m) => m.zustand === 'gespeichert').dokument, dokument(7));
  t.versuche[1].gelingen();
  await warten();
  assert.equal(t.meldungen.at(-1).dokument.anstrengung, 9);
  assert.equal(t.uhren.size, 0, 'die Uhr des ersetzten Stands 8 ist gestoppt');
});

test('Speichern: scheitert der erste, wird der gleiche vorgemerkte Stand trotzdem geschickt', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S, dokument(7));
  t.versuche[0].scheitern(new Error('weg'));
  await warten();
  await warten();
  assert.equal(t.versuche.length, 2);
});

const S2 = 'rueckmeldung/2026-12-29_erfunden-lauf';
const S3 = 'rueckmeldung/2026-12-28_erfunden-rudern';

/** Lässt nur die Uhr mit dieser Nummer ablaufen (1 ist die erste gestellte Uhr). */
function uhrAblaufen(t, nummer) {
  const uhr = t.uhren.get(nummer);
  assert.ok(uhr, `Uhr ${nummer} läuft nicht`);
  t.uhren.delete(nummer);
  uhr.f();
}

test('Speichern: hängt der erste nach «fehler» weiter, bekommt ein zweites speichern() eine neue Uhr', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.zeitlimit();
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler']);
  t.speicherer.speichern(S, dokument(8));
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler', 'speichert']);
  assert.equal(t.uhren.size, 1, 'der vorgemerkte Stand hat eine eigene Uhr');
  t.zeitlimit();
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler', 'speichert', 'fehler'],
    'antwortet der erste nie, bleibt es nicht bei «Wird gespeichert»');
});

test('Speichern: ein vorgemerkter Stand meldet nach 10 Sekunden ohne Antwort «fehler»', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S2, dokument(5));
  t.zeitlimit();
  const fehler = t.meldungen.filter((m) => m.zustand === 'fehler').map((m) => m.schluessel);
  assert.ok(fehler.includes(S2), 'auch der wartende Stand meldet «fehler»');
});

test('Speichern: läuft der alte Versuch ab, solange ein neuerer Stand wartet, zählt dessen Uhr', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S, dokument(8));
  uhrAblaufen(t, 1);
  assert.deepEqual(t.zustaende(), ['speichert', 'speichert'], 'noch keine 10 Sekunden seit dem letzten Tippen');
  uhrAblaufen(t, 2);
  assert.deepEqual(t.zustaende(), ['speichert', 'speichert', 'fehler']);
});

test('Speichern: vorgemerkte Stände anderer Einheiten gehen nie verloren', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S2, dokument(5));
  t.speicherer.speichern(S3, dokument(6));
  t.speicherer.speichern(S, dokument(8));
  await warten();
  assert.equal(t.versuche.length, 1, 'immer nur ein Schreibvorgang gleichzeitig');
  for (let i = 0; i < 4; i += 1) {
    t.versuche[i].gelingen();
    await warten();
    await warten();
  }
  assert.deepEqual(t.versuche.map((v) => v.schluessel), [S, S2, S3, S]);
  assert.equal(t.versuche[3].dokument.anstrengung, 8);
  const gespeichert = t.meldungen.filter((m) => m.zustand === 'gespeichert').map((m) => m.schluessel);
  assert.deepEqual(gespeichert, [S, S2, S3, S]);
  assert.equal(t.uhren.size, 0);
});

test('Speichern: scheitert ein Stand, wird der vorgemerkte einer anderen Einheit trotzdem geschickt', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S2, dokument(5));
  t.versuche[0].scheitern(new Error('weg'));
  await warten();
  await warten();
  assert.equal(t.versuche.length, 2);
  assert.equal(t.versuche[1].schluessel, S2);
  assert.deepEqual(t.meldungen.find((m) => m.zustand === 'fehler'), { zustand: 'fehler', schluessel: S });
});

test('Speichern: speichern() direkt in «melden» schreibt trotzdem nie zweimal gleichzeitig', async () => {
  const versuche = [];
  let gleichzeitig = 0;
  let hoechstens = 0;
  let einmal = true;
  const speicherer = rueckmeldungSpeichererErstellen({
    schreiben: (schluessel) => new Promise((gelingen) => {
      gleichzeitig += 1;
      hoechstens = Math.max(hoechstens, gleichzeitig);
      versuche.push({ schluessel, gelingen: () => { gleichzeitig -= 1; gelingen(); } });
    }),
    melden: (m) => {
      if (m.zustand !== 'gespeichert' || !einmal) return;
      einmal = false;
      speicherer.speichern(S3, dokument(4));
    },
    zeitgeber: { setTimeout: () => 1, clearTimeout: () => {} },
  });
  speicherer.speichern(S, dokument(7));
  await warten();
  speicherer.speichern(S2, dokument(5));
  versuche[0].gelingen();
  await warten();
  await warten();
  assert.equal(hoechstens, 1, 'immer nur ein Schreibvorgang gleichzeitig');
  versuche[1].gelingen();
  await warten();
  await warten();
  assert.deepEqual(versuche.map((v) => v.schluessel), [S, S2, S3]);
});

/** Stand 7 hängt («fehler»), Stand 8 wird vorgemerkt und meldet auch «fehler», dann antwortet 7. */
async function siebenSpaetGespeichert() {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  uhrAblaufen(t, 1);
  t.speicherer.speichern(S, dokument(8));
  uhrAblaufen(t, 2);
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler', 'speichert', 'fehler']);
  t.versuche[0].gelingen();
  await warten();
  await warten();
  return t;
}

test('Speichern: nach «gespeichert» für einen älteren Stand meldet der neuere wieder «speichert», mit eigener Uhr', async () => {
  const t = await siebenSpaetGespeichert();
  assert.deepEqual(t.zustaende(), ['speichert', 'fehler', 'speichert', 'fehler', 'gespeichert', 'speichert']);
  assert.equal(t.meldungen[4].dokument.anstrengung, 7);
  assert.equal(t.versuche.length, 2);
  assert.equal(t.versuche[1].dokument.anstrengung, 8);
  assert.equal(t.uhren.size, 1, 'der neuere Stand hat wieder eine laufende Uhr');
});

test('Speichern: scheitert der neuere Stand nach «gespeichert» des älteren, kommt wieder «fehler»', async () => {
  const t = await siebenSpaetGespeichert();
  t.versuche[1].scheitern(new Error('weg'));
  await warten();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'fehler', schluessel: S });
  assert.equal(t.uhren.size, 0);
});

test('Speichern: hängt der neuere Stand nach «gespeichert» des älteren, meldet seine Uhr «fehler», einmal', async () => {
  const t = await siebenSpaetGespeichert();
  t.zeitlimit();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'fehler', schluessel: S });
  t.versuche[1].scheitern(new Error('weg'));
  await warten();
  assert.equal(t.zustaende().filter((z) => z === 'fehler').length, 3, 'pro Versuch und Neustart nur einmal');
});

test('Speichern: gelingt der neuere Stand nach «gespeichert» des älteren, kommt «gespeichert» mit Stand 8', async () => {
  const t = await siebenSpaetGespeichert();
  t.versuche[1].gelingen();
  await warten();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'gespeichert', schluessel: S, dokument: dokument(8) });
  assert.equal(t.uhren.size, 0);
});

test('Speichern: speichern() direkt in der erneuten «speichert»-Meldung schreibt nie zweimal gleichzeitig', async () => {
  const versuche = [];
  let gleichzeitig = 0;
  let hoechstens = 0;
  let speichertZaehler = 0;
  const speicherer = rueckmeldungSpeichererErstellen({
    schreiben: (schluessel, dok) => new Promise((gelingen) => {
      gleichzeitig += 1;
      hoechstens = Math.max(hoechstens, gleichzeitig);
      versuche.push({ schluessel, dok, gelingen: () => { gleichzeitig -= 1; gelingen(); } });
    }),
    melden: (m) => {
      if (m.zustand !== 'speichert') return;
      speichertZaehler += 1;
      if (speichertZaehler === 3) speicherer.speichern(S2, dokument(5)); // die erneute Meldung von Stand 8
    },
    zeitgeber: { setTimeout: () => 1, clearTimeout: () => {} },
  });
  speicherer.speichern(S, dokument(7));
  await warten();
  speicherer.speichern(S, dokument(8));
  versuche[0].gelingen();
  await warten();
  await warten();
  assert.equal(speichertZaehler >= 3, true, 'Stand 8 hat wieder «speichert» gemeldet');
  assert.equal(hoechstens, 1, 'immer nur ein Schreibvorgang gleichzeitig');
  versuche[1].gelingen();
  await warten();
  await warten();
  assert.deepEqual(versuche.map((v) => v.schluessel), [S, S, S2]);
});

test('Speichern: wartet eine andere Einheit dazwischen, meldet der neuere Stand trotzdem wieder', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  uhrAblaufen(t, 1);
  t.speicherer.speichern(S2, dokument(5));
  t.speicherer.speichern(S, dokument(8));
  uhrAblaufen(t, 3);
  t.versuche[0].gelingen();
  await warten();
  await warten();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'speichert', schluessel: S }, 'direkt nach «gespeichert» von Stand 7');
  t.versuche[1].gelingen(); // S2
  await warten();
  await warten();
  assert.equal(t.versuche[2].dokument.anstrengung, 8);
  t.versuche[2].scheitern(new Error('weg'));
  await warten();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'fehler', schluessel: S });
});

test('Speichern: «gespeichert» einer anderen Einheit lässt einen Stand mit «fehler» in Ruhe', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S2, dokument(5));
  uhrAblaufen(t, 2);
  uhrAblaufen(t, 1);
  assert.deepEqual(t.meldungen.filter((m) => m.schluessel === S2).map((m) => m.zustand), ['speichert', 'fehler']);
  t.versuche[0].gelingen();
  await warten();
  await warten();
  assert.deepEqual(t.meldungen.filter((m) => m.schluessel === S2).map((m) => m.zustand), ['speichert', 'fehler'],
    'kein neues «speichert» für S2');
  assert.equal(t.uhren.size, 0, 'keine neue Uhr für S2');
});

test('Speichern: gleicher Stand mit einer anderen Einheit dazwischen wird nur einmal geschrieben', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S2, dokument(5));
  t.speicherer.speichern(S, dokument(7, '2026-12-29T18:30:01.000Z'));
  t.versuche[0].gelingen();
  await warten();
  await warten();
  t.versuche[1].gelingen();
  await warten();
  await warten();
  assert.deepEqual(t.versuche.map((v) => v.schluessel), [S, S2]);
  assert.equal(t.uhren.size, 0);
});

test('Speichern: ersetzt ein speichern() aus der erneuten «speichert»-Meldung den Stand, hat nur der neueste eine Uhr', async () => {
  let speichert = 0;
  const t = speichererErfinden((m, speicherer) => {
    if (m.zustand !== 'speichert') return;
    speichert += 1;
    if (speichert === 3) speicherer.speichern(S, dokument(9)); // in der erneuten Meldung von Stand 8
  });
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S, dokument(8));
  t.versuche[0].gelingen();
  await warten();
  await warten();
  assert.equal(speichert, 4);
  assert.deepEqual(t.versuche.map((v) => v.dokument.anstrengung), [7, 9], 'Stand 8 wird nie geschrieben');
  assert.equal(t.uhren.size, 1, 'nur die Uhr von Stand 9 läuft');
  t.versuche[1].gelingen();
  await warten();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'gespeichert', schluessel: S, dokument: dokument(9) });
  assert.equal(t.uhren.size, 0);
  assert.equal(t.zustaende().includes('fehler'), false);
});

// Spec 006, Teil 6-5b1: Kennung des Formulars («von») und «verwerfen»
test('Speichern: «von» steht in jeder Meldung des Versuchs, ohne «von» bleibt die Meldung wie bisher', async () => {
  const t = speichererErfinden();
  const formular = { erfunden: 'Formular A' };
  t.speicherer.speichern(S, dokument(7), formular);
  assert.deepEqual(t.meldungen, [{ zustand: 'speichert', schluessel: S, von: formular }]);
  await warten();
  t.versuche[0].gelingen();
  await warten();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'gespeichert', schluessel: S, dokument: dokument(7), von: formular });

  t.speicherer.speichern(S, dokument(8), formular);
  t.zeitlimit();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'fehler', schluessel: S, von: formular });
  t.speicherer.speichern(S2, dokument(5));
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'speichert', schluessel: S2 }, 'ohne «von» kein Feld «von»');
});

test('Speichern: der neuere Stand meldet nach «gespeichert» des älteren mit seinem eigenen «von»', async () => {
  const t = speichererErfinden();
  const alt = { erfunden: 'altes Formular' };
  const neu = { erfunden: 'neues Formular' };
  t.speicherer.speichern(S, dokument(7), alt);
  await warten();
  t.speicherer.speichern(S, dokument(8), neu);
  t.versuche[0].gelingen();
  await warten();
  const nachher = t.meldungen.slice(-2);
  assert.deepEqual(nachher, [
    { zustand: 'gespeichert', schluessel: S, dokument: dokument(7), von: alt },
    { zustand: 'speichert', schluessel: S, von: neu },
  ]);
});

test('verwerfen: entfernt nur den wartenden Stand dieser Einheit, seine Uhr meldet nichts', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S2, dokument(5));
  await warten();
  t.speicherer.speichern(S, dokument(8));
  t.speicherer.speichern(S3, dokument(6));
  t.speicherer.verwerfen(S);
  assert.equal(t.uhren.size, 2, 'die Uhr des verworfenen Stands ist gestoppt');
  t.zeitlimit();
  assert.deepEqual(t.meldungen.filter((m) => m.zustand === 'fehler').map((m) => m.schluessel), [S2, S3]);
  for (let i = 0; i < 2; i += 1) {
    t.versuche[i].gelingen();
    await warten();
    await warten();
  }
  assert.deepEqual(t.versuche.map((v) => v.schluessel), [S2, S3], 'der verworfene Stand geht nie hinaus');
});

test('verwerfen: der laufende Versuch lässt sich nicht aufhalten und meldet weiter', async () => {
  const t = speichererErfinden();
  t.speicherer.speichern(S, dokument(7));
  await warten();
  t.speicherer.speichern(S, dokument(8));
  t.speicherer.verwerfen(S);
  t.versuche[0].gelingen();
  await warten();
  await warten();
  assert.equal(t.versuche.length, 1, 'Stand 8 war vorgemerkt und ist verworfen');
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'gespeichert', schluessel: S, dokument: dokument(7) });

  // Scheitert der laufende Versuch nach dem Verwerfen, meldet er «fehler» (nichts Neueres wartet)
  t.speicherer.speichern(S, dokument(9));
  await warten();
  t.speicherer.verwerfen(S);
  t.versuche[1].scheitern(new Error('erfunden'));
  await warten();
  assert.deepEqual(t.meldungen.at(-1), { zustand: 'fehler', schluessel: S });
});

test('verwerfen: ohne wartenden Stand passiert nichts', () => {
  const t = speichererErfinden();
  t.speicherer.verwerfen(S);
  assert.deepEqual(t.meldungen, []);
});
