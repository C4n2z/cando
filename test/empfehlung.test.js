// Tests zu Empfehlung, Satz und «Warum?» (Spec 009, Teil 9-1) und zu den Karten mit Quelle.
// Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ANPASSEN, DURCHZIEHEN, EINLEITUNG, EMPFEHLUNG_FOLGT, ERHOLEN, FERTIG_SATZ, GRUENDE, KEINE_EMPFEHLUNG, KEINE_MESSUNG,
  KEINE_TAGESFORM, LOCKER, NORMALER_TAG, PAUSE_SATZ, RUHE_SATZ, SAETZE, SATZ_HOECHSTENS, empfehlungBestimmen, heuteBestimmen,
  kopfAusTagesform, kopfSatzBestimmen, schmerzenFuerKopf, warumZeilen, zeichenBestimmen,
} from '../src/empfehlung.js';
import {
  SCHLAF_BALKEN, WOCHE_OHNE_PLAN_DAMALS, WOCHE_OHNE_TRAINING, WOCHE_ZUM_PLAN, schlafKarteBestimmen, wocheKarteBestimmen,
} from '../src/karten.js';
import { rueckmeldungenOrdnen, uebungVorschlagen } from '../src/vorschlag.js';

const HEUTE = '2026-01-06';

/** Erfundene Tagesform von heute ohne Zeichen. */
const form = (wert, mehr = {}) => ({
  datum: HEUTE, wert, hrv: { ms: 45, normal: 41, z: 0 }, ruhepuls: { bpm: 54, normal: 55, z: 0 }, schlaf: { min: 460, wert: 82 }, ...mehr,
});
const stufe = (tagesform, schmerzen = 'nein') => empfehlungBestimmen({ tagesform, schmerzen, heuteIso: HEUTE }).stufe;

test('Kriterium 2: jede Zeile der Tabelle, mit den Grenzen 34, 35, 49 und 50', () => {
  assert.equal(stufe(form(34)), 'locker');
  assert.equal(stufe(form(35)), 'anpassen');
  assert.equal(stufe(form(49)), 'anpassen');
  assert.equal(stufe(form(50)), 'durchziehen');
  assert.equal(stufe(form(100)), 'durchziehen');
  // Gerechnet wird mit dem Wert des Rings: 49,6 zeigt 50
  assert.equal(stufe(form(49.6)), 'durchziehen');
  assert.equal(stufe(form(34.4)), 'locker');
});

test('Kriterium 2: Zeichen an den Grenzen z = −1 und 1, Schlafwert 60', () => {
  assert.equal(stufe(form(80, { hrv: { ms: 30, z: -1 } })), 'anpassen');
  assert.equal(stufe(form(80, { hrv: { ms: 30, z: -0.99 } })), 'durchziehen');
  assert.equal(stufe(form(80, { ruhepuls: { bpm: 60, z: 1 } })), 'anpassen');
  assert.equal(stufe(form(80, { ruhepuls: { bpm: 60, z: 0.99 } })), 'durchziehen');
  assert.equal(stufe(form(80, { schlaf: { min: 300, wert: 59 } })), 'anpassen');
  assert.equal(stufe(form(80, { schlaf: { min: 300, wert: 60 } })), 'durchziehen');
  // Zwei Zeichen: locker, auch bei Tagesform 100
  assert.equal(stufe(form(100, { hrv: { ms: 30, z: -1 }, ruhepuls: { bpm: 60, z: 1 } })), 'locker');
  assert.equal(stufe(form(60, { schlaf: { min: 300, wert: 40 }, hrv: { ms: 30, z: -2 } })), 'locker');
  // Unter 50 mit einem Zeichen bleibt es «Anpassen», unter 35 «Locker machen»
  assert.equal(stufe(form(40, { hrv: { ms: 30, z: -1 } })), 'anpassen');
  assert.deepEqual(zeichenBestimmen(form(80, { hrv: { ms: 30, z: -3 }, ruhepuls: { bpm: 70, z: 2 }, schlaf: { min: 200, wert: 10 } })), [
    'schlaf', 'ruhepuls', 'hrv',
  ]);
});

test('Kriterium 3: gemeldete Schmerzen führen immer zu «Locker machen», auch bei 100 und ohne Tagesform', () => {
  assert.equal(stufe(form(100), 'ja'), 'locker');
  assert.equal(stufe(null, 'ja'), 'locker');
  assert.equal(stufe({ datum: '2026-01-05', wert: 100 }, 'ja'), 'locker');
  assert.equal(stufe(form(100), 'unklar'), 'locker');
  assert.equal(stufe(null, 'unklar'), 'locker');
  for (const heute of ['lauf', 'kraft', 'kurs', 'ruhe', 'fertig', 'ohne']) {
    const kopf = kopfAusTagesform({ tagesform: form(100), lage: 'da', schmerzen: 'ja', heute, heuteIso: HEUTE });
    assert.equal(kopf.titel, LOCKER, heute);
    assert.equal(kopf.satz, `${GRUENDE.schmerzen} ${PAUSE_SATZ}`, heute);
    const ohne = kopfAusTagesform({ tagesform: null, lage: 'fehler', schmerzen: 'ja', heute, heuteIso: HEUTE });
    assert.equal(ohne.titel, LOCKER, `${heute} ohne Tagesform`);
    assert.equal(ohne.wert, null);
    assert.ok(ohne.warum, 'mit Schmerzen gibt es «Warum?»');
  }
});

test('Kriterium 3: Kopf und Gewichte widersprechen sich nie (dieselbe Liste, derselbe Tag)', () => {
  const rm = (datum, schmerzen, ueber = {}) => ({
    schluessel: `rueckmeldung/${datum}_erfunden-kraft`,
    daten: {
      schema: 1, datum, einheitId: 'erfunden-kraft', titel: 'Erfunden', art: 'kraft', ausweich: false, anstrengung: 6,
      schmerzen, notiz: '', uebungen: [{ uebung: 'erfunden-druecken', name: 'Erfunden', kg: 50, von: 6, bis: 8, ergebnis: 'oben' }],
      gespeichert: `${datum}T18:00:00.000Z`, ...ueber,
    },
  });
  const listen = {
    leer: [],
    'nein vor 3 Tagen': [rm('2026-01-03', false)],
    'ja gestern': [rm('2026-01-03', false), rm('2026-01-05', true)],
    'ja vor 40 Tagen': [rm('2025-11-27', true)],
    'ja, dann nein': [rm('2026-01-02', true), rm('2026-01-04', false)],
    'nein, dann unbekannt': [rm('2026-01-02', false), rm('2026-01-04', null)],
    'unlesbar neuer': [rm('2026-01-02', false), rm('2026-01-04', false, { schema: 9 })],
    'ja heute früh': [rm('2026-01-03', false), rm(HEUTE, true)],
  };
  const uebung = { uebung: 'erfunden-druecken', name: 'Erfunden', kg: null, von: 6, bis: 8, steigerung: 2.5, anzahl: null };
  for (const [name, daten] of Object.entries(listen)) {
    const schmerzen = schmerzenFuerKopf({ zustand: 'da', daten }, HEUTE);
    const kopfSchmerzen = ['ja', 'unklar'].includes(schmerzen);
    const kopf = kopfAusTagesform({ tagesform: form(100), lage: 'da', schmerzen, heute: 'kraft', heuteIso: HEUTE });
    const vorschlag = uebungVorschlagen({ uebung, einheitDatum: HEUTE, liste: rueckmeldungenOrdnen(daten) });
    const gewichtWegenSchmerzen = /Schmerzen/.test(vorschlag?.grund ?? '');
    assert.equal(kopf.titel === LOCKER, kopfSchmerzen, name);
    assert.equal(gewichtWegenSchmerzen, kopfSchmerzen, `${name}: Gewichte sehen dasselbe`);
  }
});

test('Rückmeldungen nicht geladen: Ring steht, aber keine Empfehlung und nie «Durchziehen»', () => {
  const laden = kopfAusTagesform({ tagesform: form(90), lage: 'da', schmerzen: 'laden', heute: 'lauf', heuteIso: HEUTE });
  assert.deepEqual([laden.wert, laden.titel, laden.satz, laden.einleitung], [90, EMPFEHLUNG_FOLGT, SAETZE.feedbackLaden, '']);
  const fehler = kopfAusTagesform({ tagesform: form(90), lage: 'da', schmerzen: 'fehler', heute: 'lauf', heuteIso: HEUTE });
  assert.deepEqual([fehler.wert, fehler.titel, fehler.satz], [90, KEINE_EMPFEHLUNG, SAETZE.feedbackFehler]);
  assert.equal(schmerzenFuerKopf({ zustand: 'laden' }, HEUTE), 'laden');
  assert.equal(schmerzenFuerKopf({ zustand: 'fehler' }, HEUTE), 'fehler');
  assert.equal(schmerzenFuerKopf(undefined, HEUTE), 'fehler');
  assert.equal(schmerzenFuerKopf({ zustand: 'da', daten: [] }, HEUTE), 'nein');
});

test('Kriterium 1: mit Daten von gestern kein Ring und keine Empfehlung, der Satz zum Abgleichen', () => {
  const gestern = { ...form(80), datum: '2026-01-05' };
  const kopf = kopfAusTagesform({ tagesform: gestern, lage: 'da', schmerzen: 'nein', heute: 'lauf', heuteIso: HEUTE });
  assert.deepEqual([kopf.wert, kopf.ringText, kopf.titel, kopf.satz, kopf.warum], [null, 'Keine Daten', KEINE_TAGESFORM, SAETZE.keine, null]);
  assert.equal(SAETZE.keine, 'Die Daten der letzten Nacht fehlen noch. Gleich deine Uhr mit Garmin ab.');
  // Mit Daten von heute: Ring, Empfehlung und Satz
  const heute = kopfAusTagesform({ tagesform: form(71), lage: 'da', schmerzen: 'nein', heute: 'lauf', heuteIso: HEUTE });
  assert.deepEqual([heute.wert, heute.ringLabel, heute.einleitung, heute.titel, heute.satz], [
    71, 'Tagesform 71 von 100', EINLEITUNG, DURCHZIEHEN, 'Du bist normal erholt. Lauf wie geplant.',
  ]);
  // Ein Wert fehlt, obwohl HRV da ist: keine Tagesform
  assert.equal(kopfAusTagesform({ tagesform: { ...form(71), wert: undefined }, lage: 'da', schmerzen: 'nein', heuteIso: HEUTE }).wert, null);
});

test('Abschnitt 8: Laden, Fehler und keine Daten haben je ihren Satz, nie einen gelben Kasten', () => {
  const satz = (lage) => kopfAusTagesform({ tagesform: null, lage, schmerzen: 'nein', heuteIso: HEUTE }).satz;
  assert.equal(satz('laden'), SAETZE.laden);
  assert.equal(satz('fehler'), 'Sie lässt sich gerade nicht laden. Trainiere nach Gefühl.');
  assert.equal(satz('keine'), SAETZE.keine);
  assert.equal(satz('da'), SAETZE.keine);
});

test('HRV und Ruhepuls ohne z zählen als «fehlt»: fehlen beide, gibt es «Keine Empfehlung»', () => {
  const ohneZ = form(80, { hrv: { ms: 45, normal: 41 }, ruhepuls: { bpm: 54 } });
  assert.equal(stufe(ohneZ), null);
  const kopf = kopfAusTagesform({ tagesform: ohneZ, lage: 'da', schmerzen: 'nein', heute: 'lauf', heuteIso: HEUTE });
  assert.deepEqual([kopf.wert, kopf.titel, kopf.satz], [80, KEINE_EMPFEHLUNG, SAETZE.ohneAngaben]);
  assert.ok(kopf.warum, 'mit Tagesform gibt es «Warum?»');
  assert.equal(stufe(form(80, { hrv: undefined, ruhepuls: undefined })), null);
  // Eines reicht
  assert.equal(stufe(form(80, { hrv: undefined })), 'durchziehen');
});

test('Satz: Grund, dann was tun, nach den Tabellen der Spec', () => {
  const satz = (tagesform, heute, schmerzen = 'nein') => kopfAusTagesform({ tagesform, lage: 'da', schmerzen, heute, heuteIso: HEUTE }).satz;
  assert.equal(satz(form(85), 'lauf'), 'Du bist gut erholt. Lauf wie geplant.');
  assert.equal(satz(form(45), 'lauf'), 'Du bist weniger erholt als sonst. Lauf am langsamen Ende der Pace.');
  assert.equal(satz(form(30), 'kraft'), 'Du bist weniger erholt als sonst. Lass die Kraft heute weg oder mach sie leicht.');
  assert.equal(satz(form(60, { ruhepuls: { bpm: 60, z: 1.4 } }), 'kraft'), 'Dein Ruhepuls ist höher als sonst. Mach pro Übung 1 Satz weniger.');
  assert.equal(satz(form(60, { hrv: { ms: 30, z: -1.4 } }), 'kurs'), 'Deine HRV ist tiefer als sonst. Nimm heute etwas Tempo raus.');
  // Mehrere Zeichen: nur das erste in der Reihenfolge Schlaf, Ruhepuls, HRV
  assert.equal(
    satz(form(60, { hrv: { ms: 30, z: -2 }, schlaf: { min: 300, wert: 50 } }), 'kurs'),
    'Du hast schlecht geschlafen. Geh nur locker mit oder mach Pause.',
  );
  assert.equal(satz(form(60), 'kurs'), 'Du bist normal erholt. Trainier wie geplant.');
  assert.equal(satz(form(60), 'ruhe'), `Du bist normal erholt. ${RUHE_SATZ}`);
  assert.equal(satz(form(60), 'ohne'), 'Du bist normal erholt.', 'ohne Plan kein Satz, der zum Training auffordert');
  assert.equal(satz(form(60), 'fertig'), `Du bist normal erholt. ${FERTIG_SATZ}`);
  assert.equal(satz(form(100), 'lauf', 'unklar'), 'Ob du noch Schmerzen hast, ist unklar. Lauf nur ganz locker oder mach Pause.');
  assert.equal(satz(null, 'kraft', 'unklar'), 'Ob du noch Schmerzen hast, ist unklar. Lass die Kraft heute weg oder mach sie leicht.');
});

test('Alle Einheiten erledigt: Titel «Erholen», ausser bei gemeldeten Schmerzen', () => {
  const kopf = (schmerzen) => kopfAusTagesform({ tagesform: form(70), lage: 'da', schmerzen, heute: 'fertig', heuteIso: HEUTE });
  assert.equal(kopf('nein').titel, ERHOLEN);
  assert.equal(kopf('nein').satz, `Du bist normal erholt. ${FERTIG_SATZ}`);
  assert.equal(kopf('unklar').titel, ERHOLEN);
  assert.equal(kopf('ja').titel, LOCKER);
  assert.equal(kopf('ja').satz, `${GRUENDE.schmerzen} ${PAUSE_SATZ}`);
});

test('Höchstens 120 Zeichen über alle Kombinationen', () => {
  const gruende = Object.keys(GRUENDE);
  for (const grund of gruende) {
    for (const s of ['locker', 'anpassen', 'durchziehen']) {
      for (const heute of ['lauf', 'kraft', 'kurs', 'ruhe', 'fertig', 'ohne']) {
        const text = kopfSatzBestimmen({ stufe: s, grund }, heute);
        assert.ok(text.length <= SATZ_HOECHSTENS, `${text.length}: ${text}`);
        assert.ok(text.startsWith(GRUENDE[grund]), 'zuerst der Grund');
      }
    }
  }
  for (const satz of Object.values(SAETZE)) assert.ok(satz.length <= SATZ_HOECHSTENS);
});

test('Welche Einheit zählt: die erste nicht erledigte, «ruhe» zählt nie', () => {
  const e = (art) => ({ art });
  assert.equal(heuteBestimmen(null), 'ohne');
  assert.equal(heuteBestimmen([]), 'ruhe');
  assert.equal(heuteBestimmen([e('ruhe')]), 'ruhe');
  assert.equal(heuteBestimmen([e('lauf'), e('kraft')]), 'lauf');
  assert.equal(heuteBestimmen([e('lauf'), e('kraft')], (_, i) => i === 0), 'kraft');
  assert.equal(heuteBestimmen([e('lauf'), e('kraft')], () => true), 'fertig');
  assert.equal(heuteBestimmen([e('ruhe'), e('geraet')]), 'kurs');
  assert.equal(heuteBestimmen([{ art: null }]), 'kurs');
});

test('«Warum?»: vier Zeilen, Normalwerte mit Einheit, fehlende Werte als «Keine Messung»', () => {
  assert.deepEqual(warumZeilen(form(71), HEUTE), [
    { name: 'Schlaf', wert: '7 h 40 min, Schlafwert 82 von 100' },
    { name: 'HRV', wert: '45 ms, sonst um 41 ms' },
    { name: 'Ruhepuls', wert: '54 bpm, sonst um 55 bpm' },
    { name: 'Tagesform', wert: `71 von 100, dein normaler Tag liegt um ${NORMALER_TAG} von 100` },
  ]);
  // Jede Zeile mit Normalwert hat die Einheit zweimal
  for (const zeile of warumZeilen(form(71), HEUTE).filter((z) => z.wert.includes('sonst um') || z.wert.includes('normaler Tag'))) {
    const einheit = { HRV: 'ms', Ruhepuls: 'bpm', Tagesform: 'von 100' }[zeile.name];
    assert.equal(zeile.wert.split(einheit).length - 1, 2, zeile.wert);
  }
  assert.deepEqual(warumZeilen({ datum: HEUTE, hrv: { ms: 45 }, ruhepuls: { bpm: 54, z: 1 }, schlaf: { min: 460 } }, HEUTE).map((z) => z.wert), [
    '7 h 40 min', '45 ms', '54 bpm', KEINE_MESSUNG,
  ]);
  // Nie ein Wert von gestern, nie 0
  assert.deepEqual(warumZeilen({ ...form(71), datum: '2026-01-05' }, HEUTE).map((z) => z.wert), Array(4).fill(KEINE_MESSUNG));
  assert.deepEqual(warumZeilen(null, HEUTE).map((z) => z.name), ['Schlaf', 'HRV', 'Ruhepuls', 'Tagesform']);
});

test('Regel 7: jede Empfehlung hat «Warum?», fehlende Grundlagen stehen dort als «Keine Messung»', () => {
  const faelle = [
    form(80, { schlaf: undefined }),
    form(40, { hrv: undefined }),
    form(20, { ruhepuls: undefined }),
    form(60, { schlaf: { min: 400 } }),
  ];
  for (const tagesform of faelle) {
    const kopf = kopfAusTagesform({ tagesform, lage: 'da', schmerzen: 'nein', heute: 'lauf', heuteIso: HEUTE });
    assert.ok([DURCHZIEHEN, ANPASSEN, LOCKER].includes(kopf.titel));
    assert.ok(Array.isArray(kopf.warum) && kopf.warum.length === 4);
    assert.ok(kopf.warum.some((z) => z.wert === KEINE_MESSUNG || !z.wert.includes('Schlafwert')), JSON.stringify(kopf.warum));
  }
  // Ohne Tagesform und ohne Schmerzen: kein Knopf
  assert.equal(kopfAusTagesform({ tagesform: null, lage: 'fehler', schmerzen: 'nein', heuteIso: HEUTE }).warum, null);
});

test('Karte Schlaf: Balken ist der Schlafwert, Satz nach der Spec mit dem Wert zum Balken', () => {
  const karte = (schlaf, datum = HEUTE) => schlafKarteBestimmen({ datum, schlaf }, HEUTE);
  assert.deepEqual(karte({ min: 460, wert: 82 }), {
    kennung: 'schlaf', name: 'Schlaf', balkenBedeutung: SCHLAF_BALKEN, wertText: '7 h 40 min', balken: 82,
    satz: 'Gut geschlafen. Schlafwert 82 von 100.', stand: 'Stand: heute',
  });
  assert.equal(karte({ min: 400, wert: 80 }).satz, 'Gut geschlafen. Schlafwert 80 von 100.');
  assert.equal(karte({ min: 400, wert: 79 }).satz, 'Mittel geschlafen. Schlafwert 79 von 100.');
  assert.equal(karte({ min: 400, wert: 60 }).satz, 'Mittel geschlafen. Schlafwert 60 von 100.');
  assert.equal(karte({ min: 400, wert: 59 }).satz, 'Wenig erholt geschlafen. Schlafwert 59 von 100.');
  assert.deepEqual([karte({ min: 400 }).balken, karte({ min: 400 }).satz], [null, 'Noch keine Einordnung.']);
  // Kein Schlaf von heute: «Noch keine Daten» mit dem Satz, was fehlt
  const leer = karte({ min: 400, wert: 80 }, '2026-01-05');
  assert.deepEqual([leer.wertText, leer.balken, leer.stand], [null, null, null]);
  assert.match(leer.satz, /Schlafdaten fehlen/);
  assert.equal(schlafKarteBestimmen(null, HEUTE).wertText, null);
});

test('Karte Letzte Woche: mit Plan «x von y h» und Balken, ohne Plan nur «x h», 0 h mit eigenem Satz', () => {
  assert.deepEqual(wocheKarteBestimmen({ stunden: 7.5, geplantStunden: 8 }), {
    kennung: 'letzte-woche', name: 'Letzte Woche', balkenBedeutung: 'Trainierte Stunden im Vergleich zu den geplanten.',
    stand: null, wertText: '7,5 von 8,0 h', balken: 94, satz: WOCHE_ZUM_PLAN,
  });
  const ohnePlan = wocheKarteBestimmen({ stunden: 7.5 });
  assert.deepEqual([ohnePlan.wertText, ohnePlan.balken, ohnePlan.satz], ['7,5 h', null, WOCHE_OHNE_PLAN_DAMALS]);
  assert.equal(WOCHE_OHNE_PLAN_DAMALS, 'Für diese Woche gab es noch keinen Plan.');
  const nichts = wocheKarteBestimmen({ stunden: 0, geplantStunden: 8 });
  assert.deepEqual([nichts.wertText, nichts.balken, nichts.satz], ['0,0 von 8,0 h', 0, WOCHE_OHNE_TRAINING]);
  assert.equal(wocheKarteBestimmen({ stunden: 0 }).satz, WOCHE_OHNE_TRAINING);
  assert.equal(wocheKarteBestimmen(null).wertText, null);
  assert.match(wocheKarteBestimmen(null).satz, /Trainings fehlen/);
});
