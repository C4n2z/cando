// Tests der Kurven für Puls und Pace (Spec 007, Teil 7-4). Alle Werte sind erfunden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  KURVE_HOEHE, PACE_KURVE, PULS_KURVE, ausreisserEntfernen, kurveBestimmen, kurveGlaetten, kurvePunkte,
  skalaBestimmen, verlaufWerte,
} from '../src/kurve.js';

/** Grösster Höhenunterschied zwischen zwei benachbarten Punkten der Linie. */
const groessterSprung = (punkte) => Math.max(...punkte.slice(1).map((p, i) => Math.abs(p.y - punkte[i].y)));
/** Wie hoch die ganze Linie reicht, vom tiefsten bis zum höchsten Punkt. */
const spannweite = (punkte) => Math.max(...punkte.map((p) => p.y)) - Math.min(...punkte.map((p) => p.y));

test('verlaufWerte: ungültige Einzelwerte zählen als null, unter 2 gültigen und über 1500 keine Kurve', () => {
  assert.deepEqual(verlaufWerte([140, 'x', 20, null, 250, 150, Number.NaN], PULS_KURVE), [140, null, null, null, null, 150, null]);
  assert.equal(verlaufWerte([140, null, 'x'], PULS_KURVE), null, 'nur 1 gültiger Wert');
  assert.equal(verlaufWerte('140,150', PULS_KURVE), null);
  assert.equal(verlaufWerte(Array(1501).fill(140), PULS_KURVE), null);
  assert.equal(verlaufWerte(Array(1500).fill(140), PULS_KURVE).length, 1500);
  assert.deepEqual(verlaufWerte([119, 120, 1200, 1201], PACE_KURVE), [null, 120, 1200, null]);
});

test('kurveGlaetten: Mittel der gültigen Werte im Fenster von 5, null bleibt null', () => {
  assert.deepEqual(kurveGlaetten([10, 20, 30, 40, 50]), [20, 25, 30, 35, 40]);
  assert.deepEqual(kurveGlaetten([10, null, 30, 40, 50]), [20, null, 32.5, 40, 40]);
});

test('ausreisserEntfernen: ein oder zwei falsche Werte beim Start fallen weg', () => {
  const pace = [900, 880, 380, 375, 372, 378, 380];
  assert.deepEqual(ausreisserEntfernen(pace, 90, 2), [null, null, 380, 375, 372, 378, 380]);
  assert.deepEqual(ausreisserEntfernen([900, 380, 375, 372], 90, 10), [null, 380, 375, 372]);
  // Eine einzelne Spitze in der Mitte, auch nach unten, und eine am Ende
  assert.deepEqual(ausreisserEntfernen([140, 141, 90, 142, 143, 200], 25, 5), [140, 141, null, 142, 143, null]);
});

test('ausreisserEntfernen: echte Intervalle bleiben (2 schnell, 2 langsam bei 60 s Abstand)', () => {
  const intervalle = [420, 420, 240, 240, 420, 420, 240, 240, 420, 420];
  assert.deepEqual(ausreisserEntfernen(intervalle, 90, 60), intervalle);
  // Bei 1 s Abstand: Abschnitte von 30 s bleiben ganz
  const lang = [...Array(30).fill(420), ...Array(30).fill(240), ...Array(30).fill(420)];
  assert.deepEqual(ausreisserEntfernen(lang, 90, 1), lang);
  // Eine Stufe (zum Beispiel ein Anstieg), danach bleibt es oben: keine Spitze
  const stufe = [130, 130, 130, 165, 166, 165, 166];
  assert.deepEqual(ausreisserEntfernen(stufe, 25, 5), stufe);
});

test('Can: Ausreisser am Anfang und null-Werte (Start, Ampel) ergeben keinen Zacken', () => {
  // 5 s Abstand: zwei falsche Werte beim Start, Ampel (null) mitten im Lauf, gleichmässig um 6:14
  const pace = [1150, 1100, 376, 372, 375, 374, null, null, null, 371, 377, 373, 376, 372, 374, 375, 373];
  const kurve = kurveBestimmen(pace, null, PACE_KURVE, 5, { schnellOben: true });
  assert.equal(kurve.punkte.length, pace.filter((x) => x !== null).length - 2, 'Stehzeiten und Startfehler ohne Punkt');
  assert.ok(spannweite(kurve.punkte) < KURVE_HOEHE * 0.25, `Spannweite ${spannweite(kurve.punkte)}`);
  assert.ok(groessterSprung(kurve.punkte) < KURVE_HOEHE * 0.1);
  // Gegenprobe: ohne Entfernen gäbe es einen Zacken über fast die ganze Höhe
  const roh = kurveGlaetten(verlaufWerte(pace, PACE_KURVE));
  const ohneFilter = kurvePunkte(roh, skalaBestimmen(roh, null, PACE_KURVE), { schnellOben: true });
  assert.ok(spannweite(ohneFilter) > KURVE_HOEHE * 0.6);
  // Puls: Ausreisser vom Gurt beim Start und einzelne null
  const puls = [200, 132, 134, null, 135, 136, null, 137, 138, 137, 139];
  assert.ok(spannweite(kurveBestimmen(puls, null, PULS_KURVE, 5).punkte) < KURVE_HOEHE * 0.5);
});

test('Kriterium 4: eine schnellere Pace steht in der Kurve höher', () => {
  const kurve = kurveBestimmen([400, 400, 400, 400, 300, 300, 300, 300], null, PACE_KURVE, 30, { schnellOben: true });
  assert.ok(kurve.punkte.at(-1).y < kurve.punkte[0].y, 'kleineres y ist höher');
  // Puls: mehr ist höher
  const puls = kurveBestimmen([120, 120, 120, 160, 160, 160], null, PULS_KURVE, 30);
  assert.ok(puls.punkte.at(-1).y < puls.punkte[0].y);
});

test('Stehzeiten: null ergibt keinen Punkt, die Linie geht darüber hinweg', () => {
  const kurve = kurveBestimmen([370, null, null, 372, 371], null, PACE_KURVE, 5, { schnellOben: true });
  assert.deepEqual(kurve.punkte.map((p) => p.x), [0, 262.5, 350]);
});

test('skalaBestimmen: umfasst immer den Zielbereich und mindestens 90 % der Werte', () => {
  const werte = [...Array(19).fill(140), 220];
  const skala = skalaBestimmen(werte, { von: 130, bis: 152 }, PULS_KURVE);
  assert.ok(skala.von <= 130 && skala.bis >= 152);
  assert.ok(skala.bis < 220, 'der einzelne Ausreisser läuft am Rand entlang');
  const drin = werte.filter((x) => x >= skala.von && x <= skala.bis).length;
  assert.ok(drin / werte.length >= 0.9);
  // Ohne Ziel und gleichmässig: mindestens 10 bpm Spanne
  const eng = skalaBestimmen([140, 140, 141], null, PULS_KURVE);
  assert.ok(eng.bis - eng.von >= 10);
  // Werte ausserhalb der Skala liegen auf dem Rand, nie ausserhalb des Bilds
  for (const p of kurvePunkte(werte, skala)) assert.ok(p.y >= 0 && p.y <= KURVE_HOEHE);
});

test('kurveBestimmen: Zielband im Bild, bei Pace mit dem schnelleren Ende oben; unter 2 Werten null', () => {
  const kurve = kurveBestimmen([380, 370, 365, 375], { von: 360, bis: 391 }, PACE_KURVE, 30, { schnellOben: true });
  assert.ok(kurve.band.y >= 0 && kurve.band.y + kurve.band.hoehe <= KURVE_HOEHE && kurve.band.hoehe > 0);
  assert.equal(kurveBestimmen([380, null], null, PACE_KURVE, 30), null);
  assert.equal(kurveBestimmen([380, 370], null, PACE_KURVE, 30).band, null, 'ohne Ziel kein Band');
});

test('ausreisserEntfernen: bei grossem Abstand fällt nur ein einzelner falscher erster oder letzter Wert weg', () => {
  assert.deepEqual(ausreisserEntfernen([1150, 395, 393, 396, 394, 900], 90, 30), [null, 395, 393, 396, 394, null]);
  // In der Mitte bleibt bei 60 s Abstand auch ein einzelner schneller Wert (kann ein echtes Intervall sein)
  assert.deepEqual(ausreisserEntfernen([420, 420, 240, 420, 420], 90, 60), [420, 420, 240, 420, 420]);
  // Ein ungültiger Abstand entfernt nichts
  assert.deepEqual(ausreisserEntfernen([1150, 395, 393], 90, 0), [1150, 395, 393]);
});

test('ausreisserEntfernen: am Rand fällt nie ein richtiger Wert weg, nur weil daneben ein falscher steht', () => {
  // Der richtige erste Wert bleibt, auch wenn gleich danach ein falscher kommt
  assert.deepEqual(ausreisserEntfernen([395, 1150, 393, 396], 90, 30), [395, 1150, 393, 396]);
  assert.deepEqual(ausreisserEntfernen([395, 1150, 393, 396, 394], 90, 5), [395, null, 393, 396, 394]);
  // Ebenso am Ende
  assert.deepEqual(ausreisserEntfernen([394, 396, 1150, 395], 90, 30), [394, 396, 1150, 395]);
});

test('skalaBestimmen: nahe Spitzen kommen in die Skala, nur weit entfernte laufen am Rand', () => {
  // Krafteinheit: Sätze (126) und Pausen (112), ein Drittel der Werte oben, ohne Ziel
  const kraft = kurveGlaetten(Array.from({ length: 82 }, (_, i) => Math.round(112 + (i % 6 < 2 ? 14 : 0) + Math.sin(i) * 2)));
  const skala = skalaBestimmen(kraft, null, PULS_KURVE);
  assert.ok(skala.von < Math.min(...kraft) && skala.bis > Math.max(...kraft), 'nichts klebt am Rand');
  const punkte = kurvePunkte(kraft, skala);
  assert.ok(punkte.every((p) => p.y > 2.5 && p.y < KURVE_HOEHE - 2.5));
});

test('ausreisserEntfernen und kurveBestimmen: 1500 Werte gehen schnell', () => {
  const werte = Array.from({ length: 1500 }, (_, i) => 140 + Math.round(Math.sin(i / 10) * 8));
  const beginn = performance.now();
  for (let i = 0; i < 10; i += 1) kurveBestimmen(werte, { von: 130, bis: 150 }, PULS_KURVE, 1);
  assert.ok(performance.now() - beginn < 500, `${Math.round(performance.now() - beginn)} ms für 10 Kurven`);
});
