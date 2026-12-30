// Tests für die gemeinsame Verbindung zu athletedata (Spec 009, Abschnitt 1; Regeln aus Spec 008).
// Alles erfunden: Werkzeuge antworten nur im Nachbau.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FRIST_MS, RANG, WIEDERHOLEN_HOECHSTENS_MS, fehlerGrund, verbindungErstellen, wiederholenNachMs,
} from '../src/athletedata.js';

/** Zeitgeber, der nur mit vorspulen läuft. */
function uhrErstellen() {
  let zeit = 0;
  let nummer = 0;
  const uhren = new Map();
  return {
    setTimeout: (f, ms) => { nummer += 1; uhren.set(nummer, { f, bis: zeit + ms }); return nummer; },
    clearTimeout: (id) => { uhren.delete(id); },
    vorspulen(ms) {
      zeit += ms;
      for (const [id, uhr] of [...uhren]) if (uhr.bis <= zeit) { uhren.delete(id); uhr.f(); }
    },
  };
}

const ruhe = async (mal = 10) => { for (let i = 0; i < mal; i += 1) await Promise.resolve(); };

test('Warteschlange: nie zwei Arbeiten gleichzeitig, kleiner Rang zuerst, gleicher Rang in Ankunftsreihenfolge', async () => {
  const v = verbindungErstellen({ claude: null, zeitgeber: uhrErstellen() });
  const ablauf = [];
  let aktiv = 0;
  let hoechstens = 0;
  const arbeit = (name) => async () => {
    aktiv += 1;
    hoechstens = Math.max(hoechstens, aktiv);
    ablauf.push(`${name} an`);
    await ruhe();
    ablauf.push(`${name} aus`);
    aktiv -= 1;
    return name;
  };
  // Im selben Moment eingereiht: Die Woche kommt zuletzt, obwohl sie zuerst kam
  const fertig = Promise.all([
    v.exklusiv(RANG.woche, arbeit('woche')),
    v.exklusiv(RANG.trainings, arbeit('trainings')),
    v.exklusiv(RANG.tagesform, arbeit('tagesform')),
    v.exklusiv(RANG.trainings, arbeit('trainings2')),
  ]);
  assert.deepEqual(await fertig, ['woche', 'trainings', 'tagesform', 'trainings2']);
  assert.equal(hoechstens, 1);
  assert.deepEqual(ablauf, [
    'tagesform an', 'tagesform aus', 'trainings an', 'trainings aus', 'trainings2 an', 'trainings2 aus', 'woche an', 'woche aus',
  ]);
  assert.equal(v.frei(), true);
});

test('Warteschlange: wirft eine Arbeit, läuft die nächste trotzdem', async () => {
  const v = verbindungErstellen({ claude: null, zeitgeber: uhrErstellen() });
  const a = v.exklusiv(1, async () => { throw new Error('erfunden'); });
  const b = v.exklusiv(2, async () => 'weiter');
  await assert.rejects(a);
  assert.equal(await b, 'weiter');
});

test('Hängt ein Aufruf nach der Frist noch, beginnt keine neue Arbeit, bis er antwortet', async () => {
  const uhr = uhrErstellen();
  const v = verbindungErstellen({ claude: null, zeitgeber: uhr });
  let antworten;
  const haengt = new Promise((ja) => { antworten = ja; });
  const erste = v.exklusiv(RANG.tagesform, () => v.mitFrist(() => haengt));
  await ruhe();
  uhr.vorspulen(FRIST_MS);
  await assert.rejects(erste, (f) => f.code === 'frist');
  let begonnen = false;
  const zweite = v.exklusiv(RANG.trainings, async () => { begonnen = true; });
  await ruhe(20);
  assert.equal(begonnen, false, 'wartet auf den hängenden Aufruf');
  assert.equal(v.frei(), false);
  antworten('zu spät');
  await zweite;
  assert.equal(begonnen, true);
});

test('Ein Werkzeug: genau eine Wiederholung bei «retryable», Fehler behalten nur den Code', async () => {
  const uhr = uhrErstellen();
  const v = verbindungErstellen({ claude: null, zeitgeber: uhr });
  const aufrufe = [];
  const mcp = {
    callTool: async (server, werkzeug, eingabe, optionen) => {
      aufrufe.push([server, werkzeug, optionen.cache]);
      throw { code: 'rate_limited', retryable: true, retryAfterMs: 99999, message: 'Erfundene Meldung mit Wert 71' };
    },
  };
  const ergebnis = v.rufenRoh(mcp, 'get_readiness_today', {});
  await ruhe();
  uhr.vorspulen(WIEDERHOLEN_HOECHSTENS_MS);
  await assert.rejects(ergebnis, (f) => {
    assert.deepEqual(f, { code: 'rate_limited' }, 'ohne Meldung');
    return true;
  });
  assert.deepEqual(aufrufe, [['athletedata', 'get_readiness_today', false], ['athletedata', 'get_readiness_today', false]]);
});

test('mcpHolen: ohne claude oder ohne callTool ist es ein Verbindungsfehler', async () => {
  for (const claude of [null, { use: async () => null }, { use: async () => ({}) }]) {
    const v = verbindungErstellen({ claude, zeitgeber: uhrErstellen() });
    await assert.rejects(v.mcpHolen(), (f) => fehlerGrund(f) === 'verbindung');
  }
});

test('fehlerGrund und wiederholenNachMs wie in Spec 008', () => {
  assert.equal(fehlerGrund({ code: 'needs_reauth' }), 'verbindung');
  assert.equal(fehlerGrund({ code: 'not_in_manifest' }), 'erlaubnis');
  assert.equal(fehlerGrund({ code: 'frist' }), 'allgemein');
  assert.equal(fehlerGrund('Erfundener Satz'), 'allgemein');
  assert.equal(wiederholenNachMs({}), 2000);
  assert.equal(wiederholenNachMs({ retryAfterMs: 500 }), 500);
  assert.equal(wiederholenNachMs({ retryAfterMs: 60000 }), 10000);
});
