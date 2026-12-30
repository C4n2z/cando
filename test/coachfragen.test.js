// Tests zum Text vom Coach im Ablauf (Spec 008, Teil 8-3): fragen, zählen, nachtragen.
// athletedata, Datenspeicher und claude.use("sample") sind nachgebaut. Alle Antworten sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COACH_WIEDER_NACH_MS } from '../src/coachfragen.js';
import { holenErstellen } from '../src/holen.js';
import { garminNachbauErstellen, testdatenErstellen } from '../src/testdaten.js';

const HEUTE = '2026-12-31';
const SCHLUESSEL = `auswertung/${HEUTE}_erfunden-locker`;
const NUR_HEUTE = {
  schema: 1,
  einheiten: [{
    datum: HEUTE, id: 'erfunden-locker', art: 'lauf', titel: 'Lockerer Lauf', dauerMin: 45,
    schritte: [{ text: 'Ruhig laufen', dauerMin: 45, puls: { von: 130, bis: 145 } }],
  }],
};
// Nur Zahlen aus den erfundenen Daten des Nachbaus: 46 min, 134 bpm
const GUTE_ANTWORT = { absaetze: ['Erfunden: Du bist 46 min ruhig gelaufen, im Schnitt mit 134 bpm.'] };

/** Zeitgeber, der nur mit «vorspulen» läuft. */
function uhrErstellen() {
  let zeit = new Date(2026, 11, 31, 9, 0).getTime();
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
  };
}

/** Ein erfundenes, schon gespeichertes Dokument von Garmin, Text noch «offen». */
const offenesDokument = (mehr = {}) => ({
  schema: 1, datum: HEUTE, einheitId: 'erfunden-locker', titel: 'Lockerer Lauf', ort: 'Musterstadt', art: 'lauf',
  quelle: 'garmin', quelleId: '11111111111', coachStand: 'offen', dauerSek: 2760, distanzM: 7100, puls: { schnitt: 134, max: 149 },
  strecke: { breite: [30.12345, 30.12399], laenge: [-40.98765, -40.98711] },
  ...mehr,
});

/**
 * Holen mit Nachbau. «auswertungen»: was schon im Datenspeicher liegt (und geladen ist).
 * «rueckmeldungen»: Stand der Rückmeldungen (Standard: geladen, leer).
 */
function aufbauen({
  plan = NUR_HEUTE, auswertungen = [], rueckmeldungen = { zustand: 'da', daten: [] }, uhr = uhrErstellen(), ...nachbauOptionen
} = {}) {
  const nachbau = garminNachbauErstellen(HEUTE, { auswertungen, ...nachbauOptionen });
  const coach = [];
  const dazu = [];
  const holen = holenErstellen({
    claude: nachbau.claude,
    zeitgeber: uhr.zeitgeber,
    jetzt: uhr.jetzt,
    lage: () => ({
      heuteIso: HEUTE, plan: { zustand: 'da', daten: plan }, auswertungen: { zustand: 'da', daten: auswertungen }, rueckmeldungen,
    }),
    dazu: (eintrag) => dazu.push(eintrag),
    coachMelden: (meldung) => coach.push(meldung),
  });
  return {
    holen, nachbau, uhr, coach, dazu, dokument: () => nachbau.gespeichert.get(SCHLUESSEL),
  };
}

const vorhanden = (daten) => [{ schluessel: SCHLUESSEL, daten }];

test('Erfolg: zuerst ohne Text gespeichert, danach eine Frage und der Text mit «fertig»', async () => {
  const t = aufbauen({ plan: testdatenErstellen(HEUTE).plan, coach: { antwort: GUTE_ANTWORT } });
  await t.holen.versuchen();
  assert.equal(t.nachbau.fragen.length, 1);
  // Erst «set» ohne Text, dann zählen, dann der Text
  const schreiben = t.nachbau.aufrufe.filter((a) => /^(set|update) /.test(a));
  assert.deepEqual(schreiben, [`set ${SCHLUESSEL}`, `update ${SCHLUESSEL} coachVersuche`, `update ${SCHLUESSEL} coach,coachStand`]);
  assert.equal(t.dazu[0].daten.coachStand, 'offen');
  assert.deepEqual(t.dokument().coach, GUTE_ANTWORT.absaetze);
  assert.equal(t.dokument().coachStand, 'fertig');
  assert.equal(t.dokument().coachVersuche, 1);
  assert.equal(t.dazu.at(-1).daten.coachStand, 'fertig');
  assert.deepEqual(t.coach, [{ schluessel: SCHLUESSEL, zustand: 'schreibt' }, { schluessel: SCHLUESSEL, zustand: 'fertig' }]);
  // In der Frage: nie Ort, Strecke, Verlauf, Datum oder Kennung
  const [frage] = t.nachbau.fragen;
  for (const verboten of ['Musterstadt', '30.', '-40.', '2026', '11111111111', 'pos']) assert.equal(frage.includes(verboten), false, verboten);
  assert.ok(frage.includes('Lockerer Lauf'));
  // Beim nächsten Öffnen keine Frage mehr
  const nochmals = aufbauen({ auswertungen: vorhanden(t.dokument()), coach: { antwort: GUTE_ANTWORT } });
  await nochmals.holen.versuchen();
  assert.equal(nochmals.nachbau.fragen.length, 0);
});

test('Kriterium 6: fremde Zahl verworfen, höchstens zwei Fragen, danach «ohne», nie eine Schleife', async () => {
  const t = aufbauen({ auswertungen: vorhanden(offenesDokument()), coach: { antwort: { absaetze: ['Erfunden: Du bist 47 min gelaufen.'] } } });
  await t.holen.versuchen();
  assert.equal(t.nachbau.fragen.length, 1);
  assert.equal(t.dokument().coachStand, 'offen', 'nach dem ersten Mal bleibt «offen»');
  assert.equal(t.dokument().coachVersuche, 1);
  assert.equal('coach' in t.dokument(), false);
  assert.deepEqual(t.coach.at(-1), { schluessel: SCHLUESSEL, zustand: 'ohne-text' });
  // Gleich nochmals (zum Beispiel Rückmeldungen kommen): kein zweiter Versuch im selben Öffnen
  await t.holen.versuchen();
  assert.equal(t.nachbau.fragen.length, 1);
  // Beim nächsten Öffnen genau ein weiterer Versuch, danach «ohne»
  t.uhr.vorspulen(COACH_WIEDER_NACH_MS);
  await t.holen.versuchen();
  assert.equal(t.nachbau.fragen.length, 2);
  assert.equal(t.dokument().coachStand, 'ohne');
  assert.equal(t.dokument().coachVersuche, 2);
  for (let i = 0; i < 3; i += 1) {
    t.uhr.vorspulen(COACH_WIEDER_NACH_MS);
    await t.holen.versuchen();
  }
  assert.equal(t.nachbau.fragen.length, 2, 'nie eine dritte Frage');
  assert.equal(t.nachbau.aufrufe.some((a) => a.startsWith('set') || a.includes('delete')), false);
});

test('Kriterium 6: auch nach Neuladen oder auf einem anderen Gerät höchstens zwei Fragen', async () => {
  const falsch = { antwort: () => { throw { code: 'upstream_error', message: 'erfunden' }; } };
  const erstes = aufbauen({ auswertungen: vorhanden(offenesDokument()), coach: falsch });
  await erstes.holen.versuchen();
  // Neu laden: neues Seitenleben, das Dokument kennt den ersten Versuch
  const zweites = aufbauen({ auswertungen: vorhanden(erstes.dokument()), coach: falsch });
  await zweites.holen.versuchen();
  assert.equal(zweites.nachbau.fragen.length, 1);
  assert.equal(zweites.dokument().coachStand, 'ohne');
  // Seite während der zweiten Frage geschlossen: coachVersuche 2 und noch «offen» → keine Frage, nur «ohne»
  const drittes = aufbauen({ auswertungen: vorhanden(offenesDokument({ coachVersuche: 2 })), coach: { antwort: GUTE_ANTWORT } });
  await drittes.holen.versuchen();
  assert.equal(drittes.nachbau.fragen.length, 0);
  assert.equal(drittes.dokument().coachStand, 'ohne');
  assert.equal('coach' in drittes.dokument(), false);
});

test('Ein Text für ein Dokument, das inzwischen «fertig» ist, wird nicht geschrieben', async () => {
  let t = null;
  const fremd = offenesDokument({ coachStand: 'fertig', coach: ['Erfunden: Text vom anderen Gerät.'] });
  t = aufbauen({
    auswertungen: vorhanden(offenesDokument()),
    coach: {
      antwort: () => {
        // Während der Frage schreibt ein anderes Gerät den Text
        t.nachbau.gespeichert.set(SCHLUESSEL, fremd);
        return GUTE_ANTWORT;
      },
    },
  });
  await t.holen.versuchen();
  assert.equal(t.dokument(), fremd);
  assert.equal(t.nachbau.aufrufe.some((a) => a.includes('coach,coachStand')), false);
  assert.deepEqual(t.dazu.at(-1), { schluessel: SCHLUESSEL, daten: fremd });
  // Schon vor der Frage «fertig»: gar keine Frage
  const vorher = aufbauen({ auswertungen: vorhanden(offenesDokument()), coach: { antwort: GUTE_ANTWORT } });
  vorher.nachbau.gespeichert.set(SCHLUESSEL, fremd);
  await vorher.holen.versuchen();
  assert.equal(vorher.nachbau.fragen.length, 0);
  assert.equal(vorher.nachbau.aufrufe.some((a) => a.startsWith('update')), false);
});

test('Erlaubt Can Claude nicht, gibt es bis zum Neuladen keine Frage mehr, und der Versuch zählt nicht', async () => {
  const zweiteAuswertung = { schluessel: `auswertung/2026-12-30_erfunden-zwei`, daten: offenesDokument({ datum: '2026-12-30', einheitId: 'erfunden-zwei', quelleId: '22222222222' }) };
  const plan = { schema: 1, einheiten: [...NUR_HEUTE.einheiten, { ...NUR_HEUTE.einheiten[0], datum: '2026-12-30', id: 'erfunden-zwei' }] };
  const t = aufbauen({
    plan, auswertungen: [...vorhanden(offenesDokument()), zweiteAuswertung], coach: { antwort: () => { throw { code: 'not_granted' }; } },
  });
  await t.holen.versuchen();
  assert.equal(t.nachbau.fragen.length, 1, 'auch die zweite Auswertung wird nicht mehr gefragt');
  assert.equal(t.dokument().coachVersuche, 0, 'der Versuch wird zurückgegeben');
  assert.equal(t.dokument().coachStand, 'offen');
  t.uhr.vorspulen(COACH_WIEDER_NACH_MS);
  await t.holen.versuchen();
  assert.equal(t.nachbau.fragen.length, 1);
  // Ohne «sample» (null) wird nichts gefragt und nichts gezählt
  const ohne = aufbauen({ auswertungen: vorhanden(offenesDokument()) });
  await ohne.holen.versuchen();
  assert.equal(ohne.nachbau.aufrufe.some((a) => a.startsWith('update')), false);
});

test('Ein Dokument ohne coachStand (von Hand) und eines nicht von Garmin bleiben, wie sie sind', async () => {
  for (const daten of [offenesDokument({ coachStand: undefined }), offenesDokument({ quelle: 'hand' }), offenesDokument({ coachStand: 'ohne' })]) {
    const t = aufbauen({ auswertungen: vorhanden(daten), coach: { antwort: GUTE_ANTWORT } });
    await t.holen.versuchen();
    assert.equal(t.nachbau.fragen.length, 0, JSON.stringify(daten.coachStand));
    assert.equal(t.nachbau.aufrufe.length, 0);
  }
});

test('Regel 6: Rückmeldungen nicht sicher geladen → keine Frage, kein Versuch gezählt', async () => {
  for (const rueckmeldungen of [{ zustand: 'laden' }, { zustand: 'fehler' }, null]) {
    const t = aufbauen({ auswertungen: vorhanden(offenesDokument()), rueckmeldungen, coach: { antwort: GUTE_ANTWORT } });
    await t.holen.versuchen();
    assert.equal(t.nachbau.fragen.length, 0, JSON.stringify(rueckmeldungen));
    assert.equal(t.nachbau.aufrufe.some((a) => a.startsWith('update')), false);
  }
});

test('Regel 6: Schmerzen in einem anderen Feedback, «unklar» oder im eigenen: ohne Pause verworfen, mit Pause gut', async () => {
  const eintrag = (datum, id, mehr) => ({ schluessel: `rueckmeldung/${datum}_${id}`, daten: { schema: 1, datum, einheitId: id, ...mehr } });
  const faelle = [
    [eintrag('2026-12-30', 'erfunden-anderes', { schmerzen: true })],
    // Eigenes Feedback meldet Schmerzen, am selben Tag sagt ein anderes «nein» (neueres «nein»: coachtext.test.js)
    [eintrag(HEUTE, 'erfunden-locker', { schmerzen: true }), eintrag(HEUTE, 'erfunden-spaeter', { schmerzen: false })],
    [eintrag('2026-12-29', 'erfunden-x', { schmerzen: false }), eintrag('2026-12-30', 'erfunden-y', { schmerzen: null })],
    [{ schluessel: `rueckmeldung/${HEUTE}_erfunden-locker`, daten: { schema: 1, datum: 'kaputt' } }],
  ];
  for (const daten of faelle) {
    const ansporn = aufbauen({
      auswertungen: vorhanden(offenesDokument()), rueckmeldungen: { zustand: 'da', daten }, coach: { antwort: { absaetze: ['Erfunden: Gib morgen Vollgas.'] } },
    });
    await ansporn.holen.versuchen();
    assert.equal(ansporn.nachbau.fragen.length, 1);
    assert.match(ansporn.nachbau.fragen[0], /Can hat Schmerzen oder Krankheit gemeldet/);
    assert.equal(ansporn.dokument().coachStand, 'offen', JSON.stringify(daten));
    assert.equal('coach' in ansporn.dokument(), false);
    const pause = aufbauen({
      auswertungen: vorhanden(offenesDokument()), rueckmeldungen: { zustand: 'da', daten }, coach: { antwort: { absaetze: ['Erfunden: Mach eine Pause und lass es abklären.'] } },
    });
    await pause.holen.versuchen();
    assert.equal(pause.dokument().coachStand, 'fertig');
  }
});

test('Kriterium 10: nichts aus Frage, Antwort oder Fehler in der Konsole', async (k) => {
  const konsole = [];
  for (const art of ['log', 'info', 'warn', 'error', 'debug']) k.mock.method(console, art, (...werte) => konsole.push(werte));
  const fehler = aufbauen({ auswertungen: vorhanden(offenesDokument()), coach: { antwort: () => { throw { code: 'refused', message: 'Musterstadt 134 bpm' }; } } });
  await fehler.holen.versuchen();
  const t = aufbauen({ auswertungen: vorhanden(offenesDokument()), coach: { antwort: GUTE_ANTWORT } });
  const holen = holenErstellen({
    claude: t.nachbau.claude,
    zeitgeber: t.uhr.zeitgeber,
    jetzt: t.uhr.jetzt,
    lage: () => ({
      heuteIso: HEUTE, plan: { zustand: 'da', daten: NUR_HEUTE }, auswertungen: { zustand: 'da', daten: vorhanden(offenesDokument()) }, rueckmeldungen: { zustand: 'da', daten: [] },
    }),
    dazu: () => { throw new Error('Erfunden: Du bist 46 min ruhig gelaufen'); },
    coachMelden: () => { throw new Error('Musterstadt'); },
  });
  await holen.versuchen();
  const text = JSON.stringify(konsole);
  for (const verboten of ['Musterstadt', '134', '46 min', 'refused', 'Erfunden']) assert.equal(text.includes(verboten), false, verboten);
  assert.ok(konsole.every((werte) => werte.length === 1 && /^CanDo: /.test(werte[0])));
});

test('Kriterium 9: coachfragen.js schreibt nur mit update in «auswertung/…», nie set, delete, plan oder karten', () => {
  const code = readFileSync(new URL('../src/coachfragen.js', import.meta.url), 'utf8');
  // «.set(» kommt nur bei Map vor (gefragt, eigene, dokumente), nie beim Datenspeicher
  assert.doesNotMatch(code, /doc\([^)]*\)\s*\.\s*(set|delete)\s*\(/);
  assert.doesNotMatch(code, /\.(delete|batch)\s*\(/);
  assert.deepEqual(code.match(/\b\w+\.set\(/g).filter((t) => !['gefragt.set(', 'eigene.set(', 'dokumente.set('].includes(t)), []);
  assert.doesNotMatch(code, /collection\(/);
  assert.doesNotMatch(code, /callTool/);
  assert.doesNotMatch(code, /['"`](plan|karten)\//);
  assert.match(code, /\.update\(/);
});
