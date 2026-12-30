// Tests zum Umrechnen der Antworten von athletedata (Spec 008, Teil 8-1). Die Form der Antworten
// ist nachgebaut, alle Werte, Namen und Orte sind erfunden.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { auswertungPruefen, auswertungSchluessel } from '../src/auswertung.js';
import {
  abtastSekunden, aktivitaetenLesen, artAusDetail, artBestimmen, auswertungBauen, detailBrauchbar, garminIdPruefen,
  kmAusRunden, ortAusName, paceAusKmh, payloadIstSatz, payloadLesen, spaziergang, verlaufLesen, verlaufStatus, zeitInSekunden,
  zielBestimmen, zonenAusUhr,
} from '../src/garmin.js';

const ERFUNDENE_LISTE = {
  activities: [{
    activityId: 11111111111, activityName: 'Musterstadt Laufen', activityType: 'RUNNING', local_date: '2026-12-31',
    startTimeInSeconds: 1798700000, durationInSeconds: 2700, distanceInMeters: 7000.4,
    averageHeartRateInBeatsPerMinute: 135, maxHeartRateInBeatsPerMinute: 151, averagePaceInMinutesPerKilometer: 6.43,
    erfundenesFeld: 'wird ignoriert',
  }],
};

/** Zonen der Uhr und die eigene Rechnung von athletedata mit anderen (erfundenen) Werten. */
const zonenDetail = (zonen) => ({
  status: 'ok',
  activity: {
    sportType: 'Run',
    name: 'Erfunden',
    watchHrZones: { zones: zonen },
    // Eigene Rechnung von athletedata: darf nie gelesen werden
    ['hr' + 'Zones']: { zones: { z1: { range: '50-60 bpm', time: '1m0s' } } },
  },
});
const UHR_ZONEN = {
  belowZ1: { range: '0-95 bpm', time: '2m0s' },
  z1: { range: '96-132 bpm', time: '33m34s' },
  z2: { range: '132-167 bpm', time: '1h02m13s' },
  z3: { range: '167-178 bpm', time: '45s' },
  z4: { range: '178-185 bpm', time: '0s' },
  z5: { range: '185+ bpm', time: '0s' },
};

test('payloadLesen: Objekt, Liste und JSON-Text, sonst null, nie ein Fehler', () => {
  assert.deepEqual(payloadLesen({ payload: { a: 1 } }), { a: 1 });
  assert.deepEqual(payloadLesen({ payload: '[1,2]' }), [1, 2]);
  assert.deepEqual(payloadLesen({ payload: '{"status":"ok"}' }), { status: 'ok' });
  assert.equal(payloadLesen({ payload: '{kaputt' }), null);
  assert.equal(payloadLesen({ payload: '"nur Text"' }), null);
  assert.equal(payloadLesen({ payload: 5 }), null);
  assert.equal(payloadLesen(null), null);
});

test('payloadIstSatz: Text, der kein JSON ist, egal mit welchem Wortlaut; sonst false', () => {
  // Erfundene Sätze: Es zählt nur, dass es Text ohne JSON ist, nie der genaue Wortlaut
  for (const satz of ['Erfunden: Keine Trainings in diesem Zeitraum.', 'Kein Training gefunden', '  x  ']) {
    assert.equal(payloadIstSatz({ payload: satz }), true, satz);
  }
  // JSON, kaputtes JSON (beginnt mit { oder [), leerer Text, fehlendes payload oder ein Objekt: kein Satz
  for (const payload of ['{"activities":[]}', '[]', '"nur Text"', '5', '{kaputt', '  [1,', '', '   ', undefined, null, { status: 'ok' }, 5]) {
    assert.equal(payloadIstSatz({ payload }), false, String(payload));
  }
  // Fehlerkennzeichen oder ein Link (zum Beispiel zum Verbinden): nie «keine Trainings»
  assert.equal(payloadIstSatz({ payload: 'Erfunden: Kein Training.', isError: true }), false);
  assert.equal(payloadIstSatz({ payload: 'Erfunden: Verbinde hier https://erfunden.example/verbinden' }), false);
  assert.equal(payloadIstSatz({ payload: 'Erfunden: siehe HTTP://erfunden.example' }), false);
  assert.equal(payloadIstSatz(null), false);
  assert.equal(payloadIstSatz('Erfunden ohne payload'), false);
});

test('detailBrauchbar: nur ein Objekt mit status «ok» und activity', () => {
  assert.equal(detailBrauchbar({ status: 'ok', activity: { sportType: 'Run' } }), true);
  assert.equal(detailBrauchbar({ status: 'ok', activity: {} }), true);
  for (const falsch of [null, undefined, 'Erfunden: Keine Einzelansicht.', { activity: {} }, { status: 'error', activity: {} },
    { status: 'ok' }, { status: 'ok', activity: 'Text' }, [{ status: 'ok', activity: {} }]]) {
    assert.equal(detailBrauchbar(falsch), false, JSON.stringify(falsch));
  }
});

test('garminIdPruefen: Ziffern als Text, Zahlen werden Text, alles andere null', () => {
  assert.equal(garminIdPruefen(11111111111), '11111111111');
  assert.equal(garminIdPruefen('22222222222'), '22222222222');
  for (const falsch of ['12a', '', -5, 1.5, null, '1'.repeat(21), { id: 1 }]) assert.equal(garminIdPruefen(falsch), null);
});

test('aktivitaetenLesen: aus «activities» oder direkt eine Liste, Ungültiges fällt weg', () => {
  const [lauf] = aktivitaetenLesen(ERFUNDENE_LISTE);
  assert.deepEqual(lauf, {
    id: '11111111111', datum: '2026-12-31', dauerSek: 2700, start: 1798700000, typ: 'RUNNING', name: 'Musterstadt Laufen',
    distanzM: 7000.4, pulsSchnitt: 135, pulsMax: 151, paceMin: 6.43,
  });
  const liste = aktivitaetenLesen([
    { activityId: 3, local_date: '2026-12-30', durationInSeconds: 1800, distanceInMeters: 0, activityType: 'STRENGTH_TRAINING' },
    { activityId: 4, local_date: '2026-13-01', durationInSeconds: 1800 },
    { activityId: 'x', local_date: '2026-12-30', durationInSeconds: 1800 },
    { activityId: 5, local_date: '2026-12-30', durationInSeconds: 0 },
    'kein Objekt',
  ]);
  assert.deepEqual(liste.map((a) => a.id), ['3']);
  assert.equal(liste[0].distanzM, null, '0 heisst: fehlt');
  assert.equal(liste[0].paceMin, null);
  assert.equal(aktivitaetenLesen({ status: 'ok' }), null);
  assert.equal(aktivitaetenLesen(null), null);
});

test('artBestimmen: Zuordnung nach Spec, ohne Gross/Klein und Trennzeichen', () => {
  const faelle = {
    RUNNING: 'lauf', treadmill_running: 'lauf', 'Trail Run': 'lauf', Run: 'lauf',
    STRENGTH_TRAINING: 'kraft', 'Weight Training': 'kraft',
    HIIT: 'kurs', Hyrox: 'kurs', CrossFit: 'kurs', cardio: 'kurs', 'Functional Fitness': 'kurs',
    INDOOR_ROWING: 'geraet', 'Ski Erg': 'geraet', 'ski-erg': 'geraet', INDOOR_CARDIO: 'geraet',
    ELLIPTICAL: 'geraet', STAIR_STEPPER: 'geraet',
    WALKING: 'anderes', CYCLING: 'anderes', '': 'anderes',
  };
  for (const [text, art] of Object.entries(faelle)) assert.equal(artBestimmen(text), art, text);
  assert.equal(artBestimmen(undefined), 'anderes');
});

test('artAusDetail: die Einzelansicht gewinnt (Can korrigiert dort), sonst die Liste', () => {
  const [lauf] = aktivitaetenLesen(ERFUNDENE_LISTE);
  assert.equal(artAusDetail({ status: 'ok', activity: { sportType: 'Strength' } }, lauf), 'kraft');
  assert.equal(artAusDetail({ status: 'ok', activity: {} }, lauf), 'lauf');
  assert.equal(artAusDetail({ status: 'no_data' }, lauf), 'lauf');
  assert.equal(artAusDetail(null, lauf), 'lauf');
});

test('zeitInSekunden: «33m34s», «1h02m13s», «45s», «0s»', () => {
  assert.equal(zeitInSekunden('33m34s'), 2014);
  assert.equal(zeitInSekunden('1h02m13s'), 3733);
  assert.equal(zeitInSekunden('45s'), 45);
  assert.equal(zeitInSekunden('0s'), 0);
  assert.equal(zeitInSekunden('2h'), 7200);
  for (const falsch of ['', 'x', '3:20', null, '30h']) assert.equal(zeitInSekunden(falsch), null);
});

test('Kriterium 5: Zonen nur aus watchHrZones, «96-132» und «132-167» werden 96–131 und 132–166', () => {
  assert.deepEqual(zonenAusUhr(zonenDetail(UHR_ZONEN)), [
    { zone: 1, von: 96, bis: 131, sek: 2014 },
    { zone: 2, von: 132, bis: 166, sek: 3733 },
    { zone: 3, von: 167, bis: 177, sek: 45 },
    { zone: 4, von: 178, bis: 184, sek: 0 },
    { zone: 5, von: 185, sek: 0 },
  ]);
  // Zone 5 als Bereich: nur «von»
  assert.equal(zonenAusUhr(zonenDetail({ ...UHR_ZONEN, z5: { range: '185-200 bpm', time: '1m0s' } }))[4].bis, undefined);
  // Ohne Zonen der Uhr: keine Zonen, auch wenn die andere Rechnung da wäre
  assert.equal(zonenAusUhr({ status: 'ok', activity: { ['hr' + 'Zones']: { zones: UHR_ZONEN } } }), null);
  // Fehlt eine Zone oder ist sie unlesbar: keine Zonen
  const { z3: _weg, ...ohneZ3 } = UHR_ZONEN;
  assert.equal(zonenAusUhr(zonenDetail(ohneZ3)), null);
  assert.equal(zonenAusUhr(zonenDetail({ ...UHR_ZONEN, z2: { range: 'viel', time: '1m0s' } })), null);
  assert.equal(zonenAusUhr(zonenDetail({ ...UHR_ZONEN, z2: { range: '132-167 bpm', time: 'lange' } })), null);
  // Alle Zeiten 0: keine Zonen (Spec 007)
  const null5 = Object.fromEntries(Object.entries(UHR_ZONEN).map(([k, z]) => [k, { ...z, time: '0s' }]));
  assert.equal(zonenAusUhr(zonenDetail(null5)), null);
});

test('Kriterium 5: «hrZones» kommt im Code nicht vor (nur watchHrZones)', () => {
  for (const datei of readdirSync(new URL('../src/', import.meta.url)).filter((d) => d.endsWith('.js'))) {
    const code = readFileSync(new URL(`../src/${datei}`, import.meta.url), 'utf8');
    assert.doesNotMatch(code, /(^|[^a-zA-Z])hrZones/, datei);
  }
});

test('kmAusRunden: Runden von 980 bis 1020 m, auf 1000 m umgerechnet, ab 2 solchen Runden', () => {
  const detail = (laps) => ({ status: 'ok', activity: {}, lap_dynamics: { laps } });
  assert.deepEqual(kmAusRunden(detail([
    { duration_s: 384, distance_m: 1000 },
    { duration_s: 392, distance_m: 980 },
    { duration_s: 380, distance_m: 1020 },
    { duration_s: 150, distance_m: 400 },
    { duration_s: 300, distance_m: 979 },
  ])), { schnellsterSek: 373, langsamsterSek: 400 });
  assert.equal(kmAusRunden(detail([{ duration_s: 384, distance_m: 1000 }])), null);
  assert.equal(kmAusRunden(detail('keine Liste')), null);
  assert.equal(kmAusRunden({ status: 'ok' }), null);
});

test('ortAusName: nur «<Ort> Laufen» oder «<Ort> Running», 2 bis 40 Zeichen', () => {
  assert.equal(ortAusName('Musterstadt Laufen'), 'Musterstadt');
  assert.equal(ortAusName('Erfundenes Dorf Running'), 'Erfundenes Dorf');
  assert.equal(ortAusName('X Laufen'), null);
  assert.equal(ortAusName(`${'a'.repeat(41)} Laufen`), null);
  assert.equal(ortAusName('Laufen'), null);
  assert.equal(ortAusName('Musterstadt Radfahren'), null);
  assert.equal(ortAusName('Morgens Laufen am See'), null);
});

test('abtastSekunden: 10 s, bei langen Trainings höchstens 1500 Werte', () => {
  assert.equal(abtastSekunden(2700), 10);
  assert.equal(abtastSekunden(15000), 10);
  assert.equal(abtastSekunden(15001), 11);
  assert.equal(abtastSekunden(36000), 24);
  assert.equal(abtastSekunden(undefined), 10);
});

test('verlaufStatus: ok, ohne (kein Verlauf) und fehler (geht vorbei)', () => {
  assert.equal(verlaufStatus({ status: 'ok', stream: { samples: [] } }), 'ok');
  assert.equal(verlaufStatus({ status: 'no_stream' }), 'ohne');
  assert.equal(verlaufStatus({ status: 'no_data' }), 'ohne');
  assert.equal(verlaufStatus({ status: 'stream_unavailable' }), 'fehler');
  assert.equal(verlaufStatus(null), 'fehler');
});

test('paceAusKmh: aus km/h wird s/km, unter 3 km/h oder ohne Wert null', () => {
  assert.equal(paceAusKmh(10), 360);
  assert.equal(paceAusKmh(3), 1200);
  assert.equal(paceAusKmh(2.9), null);
  assert.equal(paceAusKmh(40), null, 'schneller als 2:00 /km gilt als Messfehler');
  assert.equal(paceAusKmh(null), null);
});

test('verlaufLesen: Puls, Pace und Strecke an ihrer Stelle, fehlende Werte als null', () => {
  const stream = {
    status: 'ok',
    stream: {
      sample_interval_seconds: 10,
      samples: [
        't=0 hr95 5.3km/h pos30.00000,-40.00000',
        't=10 hr101',
        't=30 hr300 12km/h pos30.00010,-40.00010',
        't=40 2.5km/h pos99,-40',
        'kaputt',
        42,
      ],
    },
  };
  assert.deepEqual(verlaufLesen(stream, { lauf: true, abstandSek: 10 }), {
    verlauf: { abstandSek: 10, puls: [95, 101, null, null, null], pace: [679, null, null, 300, null] },
    strecke: { breite: [30, 30.0001], laenge: [-40, -40.0001] },
  });
  // Kein Lauf: nur Puls, keine Pace, keine Strecke
  assert.deepEqual(verlaufLesen(stream, { lauf: false, abstandSek: 10 }), {
    verlauf: { abstandSek: 10, puls: [95, 101, null, null, null] }, strecke: null,
  });
  // Ohne Verlauf
  assert.deepEqual(verlaufLesen({ status: 'no_stream' }, { lauf: true, abstandSek: 10 }), { verlauf: null, strecke: null });
  // Weniger als 2 gültige Werte: keine Kurve
  assert.deepEqual(verlaufLesen({ status: 'ok', stream: { samples: ['t=0 hr95'] } }, { lauf: false, abstandSek: 10 }),
    { verlauf: null, strecke: null });
});

test('verlaufLesen: höchstens 1500 Werte, der Abstand aus der Antwort gewinnt', () => {
  const samples = Array.from({ length: 1700 }, (_, i) => `t=${i * 20} hr120`);
  const { verlauf } = verlaufLesen({ status: 'ok', stream: { sample_interval_seconds: 20, samples } }, { lauf: false, abstandSek: 10 });
  assert.equal(verlauf.abstandSek, 20);
  assert.equal(verlauf.puls.length, 1500);
});

/** Erfundene Einheit aus dem Plan. */
const einheit = (mehr = {}) => ({
  id: 'erfunden-lauf', datum: '2026-12-31', art: 'lauf', titel: 'Erfundener Lauf', dauerMin: 60, ...mehr,
});

test('zielBestimmen: längster Schritt, Runden zählen zusammen, Pausen nicht', () => {
  const intervalle = einheit({
    schritte: [
      { text: 'Einlaufen', dauerMin: 15, puls: { von: 120, bis: 135 } },
      { text: 'Intervalle', runden: 8, dauerMin: 4, pause: { sek: 120 }, pace: { vonSek: 270, bisSek: 285 }, puls: { von: 160, bis: 172 } },
      { text: 'Auslaufen', dauerMin: 10 },
    ],
  });
  const ergebnis = zielBestimmen(intervalle);
  assert.equal(ergebnis.gesamtSek, 1920, '8 × 4 min, ohne die Pausen');
  assert.equal(ergebnis.schritt.text, 'Intervalle');
  assert.deepEqual(ergebnis.ziel, { puls: { von: 160, bis: 172 }, pace: { vonSek: 270, bisSek: 285 } });
});

test('zielBestimmen: kein Ziel, wenn der längste Schritt kürzer als die Hälfte ist oder dauerMin fehlt', () => {
  const kurz = einheit({ schritte: [{ text: 'A', dauerMin: 29, puls: { von: 130, bis: 150 } }, { text: 'B', dauerMin: 20 }] });
  assert.equal(zielBestimmen(kurz), null);
  assert.ok(zielBestimmen({ ...kurz, dauerMin: 58 }), 'genau die Hälfte reicht');
  for (const dauerMin of [undefined, 0, -10, '60']) {
    assert.equal(zielBestimmen({ ...kurz, dauerMin, schritte: [{ dauerMin: 60, puls: { von: 130, bis: 150 } }] }), null);
  }
});

test('zielBestimmen: geschätzte Pace wird zum Ziel wie eine feste (Entscheid von Can)', () => {
  // Can sieht den Bereich im Plan, darum gehört er in die Kurve: «geschaetzt» spielt keine Rolle
  assert.deepEqual(zielBestimmen(einheit({
    schritte: [{ dauerMin: 60, pace: { vonSek: 340, bisSek: 360, geschaetzt: true }, puls: { von: 125, bis: 145 } }],
  })).ziel, { puls: { von: 125, bis: 145 }, pace: { vonSek: 340, bisSek: 360 } });
  assert.deepEqual(
    zielBestimmen(einheit({ schritte: [{ dauerMin: 60, pace: { vonSek: 340, bisSek: 360, geschaetzt: true } }] })).ziel,
    zielBestimmen(einheit({ schritte: [{ dauerMin: 60, pace: { vonSek: 340, bisSek: 360 } }] })).ziel,
  );
  // Auch geschätzt: ein einzelner Wert ist kein Bereich
  assert.equal(zielBestimmen(einheit({ schritte: [{ dauerMin: 60, pace: { vonSek: 340, geschaetzt: true } }] })), null);
});

test('spaziergang: «walk» und «hik» in der Art der Liste, ohne Gross- und Kleinschreibung und Trennzeichen', () => {
  for (const typ of ['WALKING', 'walking', 'Casual_Walking', 'HIKING', 'Hike', 'speed-walking', 'TREADMILL_WALK']) {
    assert.equal(spaziergang({ typ }), true, typ);
  }
  for (const typ of ['RUNNING', 'HIIT', 'STRENGTH_TRAINING', 'INDOOR_ROWING', '', undefined]) {
    assert.equal(spaziergang({ typ }), false, String(typ));
  }
  assert.equal(spaziergang(null), false);
});

test('zielBestimmen: einzelner Puls, Teile und Gleichstand ergeben kein Ziel', () => {
  // Ein einzelner Pulswert ist kein Bereich
  assert.equal(zielBestimmen(einheit({ schritte: [{ dauerMin: 60, puls: { von: 140 } }] })), null);
  // Ein Schritt nur mit Teilen hat keine eigene Dauer, Teile werden nicht gelesen
  assert.equal(zielBestimmen(einheit({ schritte: [{ runden: 4, teile: [{ dauerMin: 10, puls: { von: 150, bis: 160 } }] }] })), null);
  // Zwei gleich lange Schritte mit verschiedenen Zielen: kein Ziel, nicht einfach der erste
  assert.equal(zielBestimmen(einheit({
    schritte: [{ dauerMin: 30, puls: { von: 130, bis: 140 } }, { dauerMin: 30, puls: { von: 150, bis: 160 } }],
  })), null);
  // Gleich lang mit gleichem Ziel: dieses Ziel
  assert.deepEqual(zielBestimmen(einheit({
    schritte: [{ dauerMin: 30, puls: { von: 130, bis: 140 } }, { dauerMin: 30, puls: { von: 130, bis: 140 } }],
  })).ziel, { puls: { von: 130, bis: 140 } });
});

test('auswertungBauen: Dokument nach Spec 007 mit quelleId und coachStand, auswertungPruefen sagt ok', () => {
  const [lauf] = aktivitaetenLesen(ERFUNDENE_LISTE);
  const plan = einheit({ dauerMin: 45, schritte: [{ text: 'Ruhig', dauerMin: 45, puls: { von: 125, bis: 145 } }] });
  const detail = {
    ...zonenDetail(UHR_ZONEN),
    lap_dynamics: { laps: [{ duration_s: 384, distance_m: 1000 }, { duration_s: 390, distance_m: 1000 }] },
  };
  const teile = verlaufLesen({ status: 'ok', stream: { samples: ['t=0 hr120 10km/h pos30,-40', 't=10 hr125 10km/h pos30.0001,-40'] } },
    { lauf: true, abstandSek: 10 });
  const dokument = auswertungBauen({
    einheit: plan, aktivitaet: lauf, detail, art: 'lauf', teile, jetzt: new Date('2026-12-31T10:00:00.000Z'),
  });
  assert.deepEqual(dokument, {
    schema: 1, datum: '2026-12-31', einheitId: 'erfunden-lauf', titel: 'Erfundener Lauf', art: 'lauf', quelle: 'garmin',
    quelleId: '11111111111', erstellt: '2026-12-31T10:00:00.000Z', dauerSek: 2700, coachStand: 'offen',
    ort: 'Musterstadt', distanzM: 7000, paceSek: 386, puls: { schnitt: 135, max: 151 },
    ziel: { puls: { von: 125, bis: 145 } },
    zonen: zonenAusUhr(detail),
    km: { schnellsterSek: 384, langsamsterSek: 390 },
    verlauf: { abstandSek: 10, puls: [120, 125], pace: [360, 360] },
    strecke: { breite: [30, 30.0001], laenge: [-40, -40] },
  });
  const geprueft = auswertungPruefen(dokument, auswertungSchluessel('2026-12-31', 'erfunden-lauf'));
  assert.equal(geprueft.zustand, 'ok');
  assert.equal(geprueft.auswertung.quelleId, '11111111111');
  assert.equal(geprueft.auswertung.coachStand, 'offen');
});

test('auswertungBauen: Kraft ohne Distanz, Pace, Ort und km; Werte ausserhalb der Grenzen fehlen', () => {
  const [kraft] = aktivitaetenLesen([{
    activityId: 22222222222, activityName: 'Musterstadt Laufen', local_date: '2026-12-30', durationInSeconds: 2400,
    distanceInMeters: 0, averageHeartRateInBeatsPerMinute: 300, maxHeartRateInBeatsPerMinute: 140, startTimeInSeconds: 1,
  }]);
  const dokument = auswertungBauen({
    einheit: einheit({ art: 'kraft', datum: '2026-12-30' }), aktivitaet: kraft, detail: null, art: 'kraft', jetzt: new Date(0),
  });
  for (const feld of ['ort', 'distanzM', 'paceSek', 'puls', 'zonen', 'km', 'verlauf', 'strecke', 'ziel']) {
    assert.equal(feld in dokument, false, feld);
  }
  // Ausweichtraining: Titel und Ziel von dem, was Can wirklich gemacht hat
  const ausweich = { titel: 'Erfundenes Ausweichtraining', dauerMin: 40, schritte: [{ dauerMin: 40, puls: { von: 110, bis: 130 } }] };
  const mitAusweich = auswertungBauen({
    einheit: einheit({ art: 'kraft', datum: '2026-12-30' }), gemacht: ausweich, aktivitaet: kraft, detail: null, art: 'kraft', jetzt: new Date(0),
  });
  assert.equal(mitAusweich.titel, 'Erfundenes Ausweichtraining');
  assert.equal(mitAusweich.einheitId, 'erfunden-lauf');
  assert.deepEqual(mitAusweich.ziel, { puls: { von: 110, bis: 130 } });
});
