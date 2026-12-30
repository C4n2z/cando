// Tests zum Lesen und Prüfen von Tagesform, Schlaf und Woche (Spec 009, Teil 9-1).
// Alle Antworten sind erfunden und nur in der Form der Spec nachgebaut.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bereitschaftLesen, geplantStunden, letzterMontag, schlafLesen, tagesformDokumentPruefen, tagesformZusammenfuehren,
  wocheDokumentPruefen, wocheStunden,
} from '../src/tagesform.js';
import { empfehlungBestimmen } from '../src/empfehlung.js';
import { aktivitaetenLesen } from '../src/garmin.js';

const HEUTE = '2026-01-06';

/** Erfundene Antwort von get_readiness_today wie in der Spec, mit Feldern, die ignoriert werden. */
const bereitschaft = (ueber = {}, kontext = {}) => ({
  status: 'ok',
  as_of: HEUTE,
  readiness_score: 71,
  recovery_score: 70,
  verdict: 'erfunden: hart trainieren',
  context: {
    hrv: 45, hrv_baseline_60d: 41, hrv_z: 0.5, resting_hr: 54, rhr_baseline_60d: 55, rhr_z: -0.2, ...kontext,
  },
  ...ueber,
});

test('Tagesform: die Werte der Spec, «verdict» und «recovery_score» werden nie gelesen', () => {
  assert.deepEqual(bereitschaftLesen(bereitschaft()), {
    datum: HEUTE, wert: 71, hrv: { ms: 45, normal: 41, z: 0.5 }, ruhepuls: { bpm: 54, normal: 55, z: -0.2 },
  });
  const gelesen = JSON.stringify(bereitschaftLesen(bereitschaft()));
  assert.doesNotMatch(gelesen, /erfunden|70/);
});

test('Tagesform: einzelne Werte null oder Unsinn fallen einzeln weg, nie 0 oder der Normalwert als Ersatz', () => {
  assert.deepEqual(bereitschaftLesen(bereitschaft({ readiness_score: null }, { hrv: null, rhr_z: 'hoch' })), {
    datum: HEUTE, ruhepuls: { bpm: 54, normal: 55 },
  });
  // Ein z ohne Messung hat keine Bedeutung: kein hrv
  assert.equal(bereitschaftLesen(bereitschaft({}, { hrv: 0 })).hrv, undefined);
  assert.equal(bereitschaftLesen(bereitschaft({ readiness_score: 101 })).wert, undefined);
  assert.equal(bereitschaftLesen(bereitschaft({ readiness_score: -1 })).wert, undefined);
  assert.equal(bereitschaftLesen(bereitschaft({ readiness_score: 0 })).wert, 0, '0 ist ein gültiger Wert der Skala');
  assert.equal(bereitschaftLesen(bereitschaft({}, { resting_hr: 400 })).ruhepuls, undefined);
  assert.deepEqual(bereitschaftLesen(bereitschaft({}, { hrv_z: 99 })).hrv, { ms: 45, normal: 41 });
  assert.deepEqual(bereitschaftLesen(bereitschaft({ context: 'kaputt' })), { datum: HEUTE, wert: 71 });
});

test('Tagesform: ohne gültiges as_of oder ohne Objekt gibt es nichts', () => {
  for (const falsch of [null, 'Erfundener Satz', [], bereitschaft({ as_of: '2026-13-01' }), bereitschaft({ as_of: undefined })]) {
    assert.equal(bereitschaftLesen(falsch), null, JSON.stringify(falsch));
  }
  // Ein älteres Datum wird gelesen; ob es von heute ist, entscheidet die Empfehlung
  assert.equal(bereitschaftLesen(bereitschaft({ as_of: '2026-01-05' })).datum, '2026-01-05');
});

test('Schlaf: nur die Nacht mit dem heutigen Aufwachtag, still_syncing wird gemerkt', () => {
  const antwort = { nights: [
    { date: '2026-01-05', asleep_min: 400, score: 70 },
    { date: HEUTE, asleep_min: 460, score: 82, still_syncing: true },
  ] };
  assert.deepEqual(schlafLesen(antwort, HEUTE), { min: 460, wert: 82, laeuft: true });
  assert.deepEqual(schlafLesen(antwort.nights, HEUTE), { min: 460, wert: 82, laeuft: true }, 'auch direkt eine Liste');
  assert.deepEqual(schlafLesen({ nights: [{ date: HEUTE, asleep_min: 460, score: null }] }, HEUTE), { min: 460, laeuft: false });
  assert.equal(schlafLesen({ nights: [{ date: '2026-01-05', asleep_min: 400 }] }, HEUTE), null, 'nur gestern');
  for (const falsch of [null, 'Erfundener Satz', { nights: 'x' }, { nights: [{ date: HEUTE, asleep_min: 0 }] }, { nights: [{ date: HEUTE, asleep_min: 2000 }] }]) {
    assert.equal(schlafLesen(falsch, HEUTE), null, JSON.stringify(falsch));
  }
});

test('Kriterium 8: «Letzte Woche» zählt Skifahren, Spaziergänge, Wanderungen und kurze Trainings nicht', () => {
  const roh = (id, typ, datum, sek) => ({ activityId: id, activityType: typ, local_date: datum, durationInSeconds: sek });
  const liste = aktivitaetenLesen({ activities: [
    roh(1, 'RUNNING', '2025-12-29', 3600),
    roh(2, 'STRENGTH_TRAINING', '2025-12-30', 2700),
    roh(3, 'HIIT', '2025-12-31', 3600),
    roh(4, 'INDOOR_ROWING', '2026-01-01', 1800),
    roh(5, 'RESORT_SKIING_SNOWBOARDING_WS', '2026-01-02', 10800),
    roh(6, 'CROSS_COUNTRY_SKIING_WS', '2026-01-02', 3600),
    roh(7, 'WALKING', '2026-01-03', 3600),
    roh(8, 'HIKING', '2026-01-04', 7200),
    roh(9, 'RUNNING', '2026-01-04', 240),
    roh(10, 'RUNNING', '2026-01-05', 3600),
    roh(11, 'RUNNING', '2025-12-28', 3600),
  ] });
  // Montag 29.12. bis Sonntag 4.1.: 1 + 0,75 + 1 + 0,5 Stunden
  assert.equal(wocheStunden(liste, '2025-12-29'), 3.25);
  assert.equal(wocheStunden([], '2025-12-29'), 0);
  assert.equal(letzterMontag(HEUTE), '2025-12-29');
  assert.equal(letzterMontag('2026-01-05'), '2025-12-29', 'am Montag die Woche davor');
});

test('Geplante Stunden: alles ausser «ruhe»; fehlt eine Dauer, ist es null statt zu tief', () => {
  const plan = (einheiten) => ({ schema: 1, einheiten });
  const e = (datum, art, dauerMin) => ({ id: `erfunden-${datum}-${art}`, datum, art, titel: 'Erfunden', dauerMin });
  assert.equal(geplantStunden(plan([e('2025-12-29', 'lauf', 60), e('2025-12-30', 'kraft', 30), e('2025-12-31', 'ruhe')]), '2025-12-29'), 1.5);
  assert.equal(geplantStunden(plan([e('2025-12-29', 'lauf', 60), e('2025-12-30', 'kraft')]), '2025-12-29'), null);
  assert.equal(geplantStunden(plan([e('2025-12-22', 'lauf', 60)]), '2025-12-29'), 0, 'andere Woche zählt nicht');
  assert.equal(geplantStunden('kaputt', '2025-12-29'), null);
  assert.equal(geplantStunden({ schema: 2, einheiten: [] }, '2025-12-29'), null);
});

test('Gespeicherte Tagesform: Datum muss zum Schlüssel passen, höheres schema heisst «zu-neu»', () => {
  const gut = {
    schema: 1, datum: HEUTE, stand: '2026-01-06T07:00:00.000Z', wert: 71, hrv: { ms: 45, normal: 41, z: 0.5 },
    ruhepuls: { bpm: 54 }, schlaf: { min: 460, wert: 82 },
  };
  assert.deepEqual(tagesformDokumentPruefen(gut, HEUTE), {
    zustand: 'ok', tagesform: { datum: HEUTE, stand: gut.stand, wert: 71, hrv: gut.hrv, ruhepuls: { bpm: 54 }, schlaf: gut.schlaf },
  });
  assert.equal(tagesformDokumentPruefen(gut, '2026-01-05').zustand, 'unlesbar');
  assert.equal(tagesformDokumentPruefen({ ...gut, schema: 2 }, HEUTE).zustand, 'zu-neu');
  assert.equal(tagesformDokumentPruefen('kaputt', HEUTE).zustand, 'unlesbar');
  assert.deepEqual(tagesformDokumentPruefen({ datum: HEUTE, wert: 'viel', schlaf: { min: 0 } }, HEUTE), { zustand: 'ok', tagesform: { datum: HEUTE } });
});

test('Gespeicherte Woche: Montag und Stunden müssen gültig sein', () => {
  assert.deepEqual(wocheDokumentPruefen({ schema: 1, montag: '2025-12-29', stunden: 7.5, geplantStunden: 8 }, '2025-12-29'), {
    zustand: 'ok', woche: { montag: '2025-12-29', stunden: 7.5, geplantStunden: 8 },
  });
  assert.equal(wocheDokumentPruefen({ montag: '2025-12-29', stunden: -1 }, '2025-12-29').zustand, 'unlesbar');
  assert.equal(wocheDokumentPruefen({ montag: '2025-12-22', stunden: 1 }, '2025-12-29').zustand, 'unlesbar');
  assert.equal(wocheDokumentPruefen({ schema: 3, montag: '2025-12-29', stunden: 1 }, '2025-12-29').zustand, 'zu-neu');
  assert.deepEqual(wocheDokumentPruefen({ montag: '2025-12-29', stunden: 0 }, '2025-12-29').woche, { montag: '2025-12-29', stunden: 0 });
});

test('Kriterium 9: Zusammenführen ersetzt nie einen vorhandenen Wert durch «fehlt»', () => {
  const alt = { datum: HEUTE, stand: 'x', wert: 71, hrv: { ms: 45, normal: 41, z: 0.5 }, schlaf: { min: 460, wert: 82 } };
  // Neu fehlen Wert und Schlaf, die HRV hat kein z mehr: alles Alte bleibt
  const { dokument, geaendert } = tagesformZusammenfuehren(alt, { hrv: { ms: 45, normal: 41 } }, HEUTE);
  assert.deepEqual(dokument, { datum: HEUTE, wert: 71, hrv: { ms: 45, normal: 41, z: 0.5 }, schlaf: { min: 460, wert: 82 } });
  assert.equal(geaendert, false, 'nichts Neues: nicht schreiben');
  // Neuer Schlaf und neuer Ruhepuls kommen dazu
  const neu = tagesformZusammenfuehren(alt, { schlaf: { min: 470, wert: 84 }, ruhepuls: { bpm: 53 } }, HEUTE);
  assert.deepEqual(neu.dokument.schlaf, { min: 470, wert: 84 });
  assert.deepEqual(neu.dokument.ruhepuls, { bpm: 53 });
  assert.equal(neu.dokument.wert, 71);
  assert.equal(neu.geaendert, true);
  // Ohne altes Dokument: nur das Neue
  assert.deepEqual(tagesformZusammenfuehren(null, { wert: 50 }, HEUTE), { dokument: { datum: HEUTE, wert: 50 }, geaendert: true });
  assert.equal(tagesformZusammenfuehren(null, {}, HEUTE).geaendert, false, 'ohne Werte gibt es nichts zu schreiben');
});

test('Regel 7: eine neue Messung bekommt nie das z oder den Schlafwert der alten', () => {
  const alt = {
    datum: HEUTE, wert: 71, hrv: { ms: 45, normal: 41, z: 0.5 }, ruhepuls: { bpm: 54, normal: 55, z: -0.2 }, schlaf: { min: 460, wert: 82 },
  };
  const { dokument } = tagesformZusammenfuehren(alt, { hrv: { ms: 30, normal: 41 }, ruhepuls: { bpm: 62, normal: 55 }, schlaf: { min: 480 } }, HEUTE);
  assert.deepEqual(dokument.hrv, { ms: 30, normal: 41 }, 'kein altes z an der neuen HRV');
  assert.deepEqual(dokument.ruhepuls, { bpm: 62, normal: 55 });
  assert.deepEqual(dokument.schlaf, { min: 480 }, 'kein alter Schlafwert an der neuen Nacht');
  // Folge für den Kopf: Ohne z zählen HRV und Ruhepuls als «fehlt», es gibt nie «Durchziehen» mit altem z
  const empfehlung = empfehlungBestimmen({ tagesform: dokument, schmerzen: 'nein', heuteIso: HEUTE });
  assert.notEqual(empfehlung.stufe, 'durchziehen');
});
