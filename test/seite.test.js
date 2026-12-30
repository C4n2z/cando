// Prüft die gebaute Seite gegen die Akzeptanzkriterien 1 bis 6 von Spec 001.
// Alle Tests in dieser Datei laufen nacheinander, weil sie dist/ neu bauen.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { test } from 'node:test';
import vm from 'node:vm';
import { bauen, zielDatei } from '../scripts/bauen.js';
import { starten } from '../scripts/server.js';
import { dokumentErstellen, kennungenAus } from './hilfen/mini-dom.js';

const lesen = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8');
const seite = await bauen();

test('Kriterium 1: genau eine Datei dist/index.html mit Doctype, lang und Titel', () => {
  assert.deepEqual(readdirSync(new URL('../dist/', import.meta.url)), ['index.html']);
  assert.ok(seite.startsWith('<!DOCTYPE html>'));
  assert.match(seite, /<html lang="de">/);
  assert.match(seite, /<title>CanDo<\/title>/);
});

test('Kriterium 1: Inhalt laut Spec 002 (Schriftzug, Kopfbereich, Woche, Karten, Hinweis auf Testdaten)', () => {
  assert.match(seite, /<h1 class="schriftzug">CanDo<\/h1>/);
  for (const id of ['datum', 'ring', 'ring-zahl', 'empfehlung-titel', 'empfehlung-satz', 'woche', 'tageszeile', 'training', 'karten']) {
    assert.match(seite, new RegExp(`id="${id}"`), id);
  }
  assert.match(seite, /Alle Werte sind erfundene Testdaten\./);
});

test('Spec 002: Suchbeschreibung direkt nach dem Titel, zwei Sätze, ohne Namen', () => {
  const meta = seite.match(/<\/title>\s*<meta name="claude:search" content="([^"]+)">/);
  assert.ok(meta, 'meta claude:search fehlt oder steht nicht direkt nach dem Titel');
  assert.equal(meta[1].split(/(?<=\.)\s+/).length, 2);
  assert.doesNotMatch(meta[1], /\bCan\b|Ikiz/);
});

test('Kriterium 2: die Seite lädt nichts nach', () => {
  const verboten = [/\bsrc\s*=/i, /\bhref\s*=/i, /srcset/i, /url\(/i, /@import/i, /:\/\//, /<link/i, /import\(/, /fetch\(/, /XMLHttpRequest/, /<iframe/i];
  for (const muster of verboten) {
    assert.doesNotMatch(seite, muster);
  }
  assert.equal(seite.match(/<script/g).length, 1);
  assert.equal(seite.match(/<style/g).length, 1);
});

test('Kriterium 3: npm start baut zuerst', async () => {
  writeFileSync(zielDatei, 'alt');
  const server = await starten(0);
  try {
    assert.ok(readFileSync(zielDatei, 'utf8').startsWith('<!DOCTYPE html>'));
  } finally {
    await new Promise((fertig) => server.close(fertig));
  }
});

test('Kriterium 3: / liefert 200, alles andere 404, nur auf 127.0.0.1', async () => {
  const server = await starten(0);
  try {
    const { address, port } = server.address();
    assert.equal(address, '127.0.0.1');
    const basis = `http://127.0.0.1:${port}`;

    const start = await fetch(`${basis}/`);
    assert.equal(start.status, 200);
    assert.match(start.headers.get('content-type'), /text\/html/);
    assert.equal(await start.text(), seite);

    for (const pfad of ['/index.html', '/dist/index.html', '/x', '/../package.json']) {
      const antwort = await fetch(`${basis}${pfad}`);
      await antwort.arrayBuffer();
      assert.equal(antwort.status, 404, pfad);
    }
  } finally {
    await new Promise((fertig) => server.close(fertig));
  }
});

/** Schickt eine Anfrage mit genau diesem Pfad, ohne dass fetch ihn umschreibt. */
function rohAnfragen(port, pfad) {
  return new Promise((fertig, fehler) => {
    const anfrage = request({ host: '127.0.0.1', port, path: pfad }, (antwort) => {
      antwort.resume();
      antwort.on('end', () => fertig(antwort.statusCode));
    });
    anfrage.on('error', fehler);
    anfrage.end();
  });
}

test('Kriterium 3: seltsame Pfade wie // geben 404 und bringen den Server nicht zum Absturz', async () => {
  const server = await starten(0);
  try {
    const { port } = server.address();
    for (const pfad of ['//', '//x/', '//x', '/?a', '/%2e%2e/package.json']) {
      const erwartet = pfad === '/?a' ? 200 : 404;
      assert.equal(await rohAnfragen(port, pfad), erwartet, pfad);
    }
    assert.equal(await rohAnfragen(port, '/'), 200, 'Server läuft danach weiter');
  } finally {
    await new Promise((fertig) => server.close(fertig));
  }
});

function skriptAusfuehren(fenster) {
  const skript = seite.match(/<script>([\s\S]*)<\/script>/)[1];
  const dokument = dokumentErstellen(kennungenAus(seite));
  const fehler = [];
  const konsole = Object.fromEntries(['error', 'warn', 'log', 'info', 'debug'].map((f) => [f, (...teile) => fehler.push(teile.join(' '))]));
  // Wie im Browser gibt es eine Uhr. Sie wird gestoppt, sobald eine Antwort da ist.
  vm.runInNewContext(skript, { document: dokument, console: konsole, setTimeout, clearTimeout, ...fenster });
  return { dokument, fehler };
}

test('Kriterium 5: die Seite läuft ohne claude und ohne Fehlermeldung', () => {
  const { dokument, fehler } = skriptAusfuehren({});
  assert.equal(dokument.documentElement.dataset.umgebung, 'lokal');
  assert.deepEqual(fehler, []);
  assert.equal(dokument.getElementById('empfehlung-titel').textContent, 'Durchziehen', 'Kopfbereich ist gefüllt');
  assert.equal(dokument.getElementById('woche').children.length, 7, 'Woche ist aufgebaut');
});

test('Spec 002: unbekannter Testfall gilt als normal', () => {
  const { dokument } = skriptAusfuehren({ candoTestfall: '<b>x</b>' });
  assert.equal(dokument.getElementById('empfehlung-titel').textContent, 'Durchziehen');
});

test('Kriterium 5: mit claude wird das Artefakt erkannt', () => {
  const { dokument } = skriptAusfuehren({ claude: { use: async () => null } });
  assert.equal(dokument.documentElement.dataset.umgebung, 'artefakt');
});

/** Wartet, bis alle offenen Versprechen (Promises) erledigt sind. */
const warten = () => new Promise((fertig) => { setImmediate(fertig); });

/**
 * Nachgebautes claude. Jeder Lese- und Schreibzugriff wird mit Pfad aufgeschrieben, zum Beispiel
 * «set plan/2026-12-28». Schreiben löst einen Fehler aus.
 * Mit «rueckmeldungSetzen: true» gelingt genau set auf «rueckmeldung/<datum>_<id>»; sein Inhalt steht
 * in «inhalte». Jeder andere Schreibzugriff wird weiter aufgeschrieben und wirft.
 * «snap» ist, was get() auf einem Dokument liefert, «abfrage», was get() auf einer Sammlung liefert.
 */
function claudeMitSpeicher(snap, abfrage = { docs: [], metadata: { fromCache: false } }, { rueckmeldungSetzen = false } = {}) {
  const schreiben = [];
  const gelesen = [];
  const inhalte = [];
  const erlaubt = (f, pfad) => rueckmeldungSetzen && f === 'set' && /^rueckmeldung\/\d{4}-\d{2}-\d{2}_[a-z0-9-]+$/.test(pfad);
  const schreibFunktionen = (pfad) => Object.fromEntries(['set', 'update', 'delete', 'add', 'batch']
    .map((f) => [f, (inhalt) => {
      schreiben.push(`${f} ${pfad}`);
      if (!erlaubt(f, pfad)) throw new Error('nicht schreiben');
      inhalte.push(JSON.parse(JSON.stringify(inhalt)));
      return Promise.resolve();
    }]));
  const sammlung = (pfad) => {
    const anfrage = {
      where: () => anfrage, orderBy: () => anfrage, limit: () => anfrage,
      get: async () => { gelesen.push(pfad); return abfrage; },
    };
    return { ...schreibFunktionen(pfad), ...anfrage, doc: (id) => dokument(`${pfad}/${id}`) };
  };
  const dokument = (pfad) => ({
    ...schreibFunktionen(pfad), get: async () => { gelesen.push(pfad); return snap; }, collection: (p) => sammlung(`${pfad}/${p}`),
  });
  const db = { ...schreibFunktionen('db'), doc: dokument, collection: sammlung };
  return { claude: { use: async () => db }, schreiben, gelesen, inhalte };
}

/** Sammlung eines Pfads: «plan/2026-12-28» → «plan», «rueckmeldung» → «rueckmeldung». */
const sammlungVon = (pfad) => pfad.split('/')[0];

test('Spec 004, Kriterium 2: im Artefakt nie Testdaten, auch nicht mit Testfall', async () => {
  const erfunden = JSON.parse(JSON.stringify((await import('../src/testdaten.js')).testdatenErstellen('2026-12-31')));
  const { claude, schreiben } = claudeMitSpeicher({ exists: false, metadata: { fromCache: false }, data: () => undefined });
  const { dokument, fehler } = skriptAusfuehren({ claude, candoTestfall: 'normal' });
  const pruefen = () => {
    assert.equal(dokument.getElementById('karten-bereich').hidden, true);
    assert.equal(dokument.getElementById('hinweis').hidden, true);
    assert.equal(dokument.getElementById('empfehlung-titel').textContent, 'Noch keine Tagesform');
    const text = dokument.body.textContent;
    assert.doesNotMatch(text, /Durchziehen|Schwellenlauf|erfunden/i);
    for (const einheit of erfunden.plan.einheiten) assert.ok(!text.includes(einheit.titel), einheit.titel);
  };
  pruefen();
  assert.equal(dokument.getElementById('training').textContent, 'Plan wird geladen');
  await warten();
  pruefen();
  assert.match(dokument.getElementById('training').textContent, /Für diese Woche ist noch kein Plan da./);
  assert.deepEqual(schreiben, [], 'Spec 004, Kriterium 3: nie schreiben');
  assert.deepEqual(fehler, []);
});

test('Spec 004: im Artefakt erscheint der Plan aus dem Datenspeicher, lokal bleiben Karten sichtbar', async () => {
  const plan = Object.freeze({ schema: 1, einheiten: Object.freeze([]) });
  const { claude, schreiben } = claudeMitSpeicher(Object.freeze({ exists: true, data: () => plan }));
  const { dokument, fehler } = skriptAusfuehren({ claude });
  await warten();
  assert.match(dokument.getElementById('training').textContent, /Ruhetag/);
  assert.deepEqual(schreiben, []);
  assert.deepEqual(fehler, []);

  const lokal = skriptAusfuehren({});
  assert.equal(lokal.dokument.getElementById('karten-bereich').hidden, false);
  assert.equal(lokal.dokument.getElementById('hinweis').hidden, false);
});

// Seit Spec 007 kommt «auswertung» dazu: Die Auswertungen der Woche werden beim Start gelesen.
// Seit Spec 009 auch «tagesform» und «woche»: Das Gespeicherte steht sofort da. Ohne athletedata wird nichts geschrieben.
test('Spec 006, Abschnitt 4, Spec 007 und 009: beim Start wird nur aus plan, rueckmeldung, auswertung, tagesform und woche gelesen, geschrieben wird nichts', async () => {
  const plan = Object.freeze({ schema: 1, einheiten: Object.freeze([]) });
  const planSnap = Object.freeze({ exists: true, metadata: { fromCache: false }, data: () => plan });
  const rueckmeldung = Object.freeze({ schema: 1, datum: '2026-12-22', einheitId: 'erfunden-kraft', anstrengung: 7, notiz: 'Erfundene Notiz' });
  const voll = { docs: [Object.freeze({ id: '2026-12-22_erfunden-kraft', exists: true, data: () => rueckmeldung })], metadata: { fromCache: false } };
  const faelle = {
    'mit Rückmeldungen': voll,
    'mit Rückmeldungen aus dem Zwischenspeicher': { ...voll, metadata: { fromCache: true } },
    'leer und bestätigt': { docs: [], metadata: { fromCache: false } },
    'leer nur aus dem Zwischenspeicher': { docs: [], metadata: { fromCache: true } },
  };
  for (const [fall, abfrage] of Object.entries(faelle)) {
    const { claude, schreiben, gelesen } = claudeMitSpeicher(planSnap, abfrage);
    const { dokument, fehler } = skriptAusfuehren({ claude });
    await warten();
    assert.deepEqual([...new Set(gelesen.map(sammlungVon))].sort(), ['auswertung', 'plan', 'rueckmeldung', 'tagesform', 'woche'], fall);
    assert.deepEqual(schreiben, [], fall);
    assert.deepEqual(fehler, [], fall);
    assert.match(dokument.getElementById('training').textContent, /Ruhetag/, fall);
    assert.doesNotMatch(dokument.body.textContent, /Erfundene Notiz/, fall);
  }
});

// Bis 6-4c prüfte dieser Test, dass es im Artefakt keinen Knopf gibt (Wunsch von Can). Ab 6-4c steht er da.
test('Spec 006, ab 6-4c: im Artefakt steht der Knopf «Feedback geben» wie lokal, angezeigt wird ohne Schreiben', async () => {
  const { isoAusDatum, wocheBerechnen } = await import('../src/datum.js');
  // Montag dieser Woche liegt nie in der Zukunft: Dort gäbe es den Knopf, wenn er erlaubt wäre
  const montag = wocheBerechnen(isoAusDatum(new Date()))[0].iso;
  const plan = Object.freeze({
    schema: 1,
    einheiten: Object.freeze([{ id: 'erfunden-kraft', datum: montag, art: 'kraft', titel: 'Erfundene Einheit', schritte: [{ text: 'Erfunden', dauerMin: 5 }] }]),
  });
  const planSnap = Object.freeze({ exists: true, metadata: { fromCache: false }, data: () => plan });
  const { claude, schreiben } = claudeMitSpeicher(planSnap);
  const montagWaehlen = (dokument) => dokument.getElementById('woche').children
    .find((tag) => tag.getAttribute('data-datum') === montag).click();
  const feedbackKnoepfe = (dokument) => dokument.body.finden((e) => e.classList.contains('feedback-knopf'));

  const artefakt = skriptAusfuehren({ claude });
  await warten();
  montagWaehlen(artefakt.dokument);
  assert.match(artefakt.dokument.getElementById('training').textContent, /Erfundene Einheit/);
  assert.deepEqual(feedbackKnoepfe(artefakt.dokument).map((k) => k.textContent), ['Feedback geben']);
  assert.equal(feedbackKnoepfe(artefakt.dokument)[0].getAttribute('aria-disabled'), null, 'nach dem Laden frei');
  assert.deepEqual(schreiben, []);
  assert.deepEqual(artefakt.fehler, []);

  const lokal = skriptAusfuehren({});
  montagWaehlen(lokal.dokument);
  assert.equal(feedbackKnoepfe(lokal.dokument).length, 1, 'Gegenprobe: lokal steht der Knopf da');
});

test('Kriterium 6: alle Farben aus docs/design.md stehen als Variablen an einer Stelle', () => {
  const farbteil = lesen('docs/design.md').split('### Farben')[1].split('###')[0];
  const designFarben = [...new Set(farbteil.match(/#[0-9A-Fa-f]{6}\b/g))];
  assert.ok(designFarben.length >= 11, 'Farbtabelle in design.md nicht gefunden');

  const css = lesen('src/stil.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const bloecke = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].filter((b) => /#|rgba?\(/.test(b[1]));
  assert.equal(bloecke.length, 1, 'Farben müssen in genau einem :root-Block stehen');
  const farbBlock = bloecke[0][1];

  for (const farbe of designFarben) {
    assert.match(farbBlock, new RegExp(`--[a-z-]+:\\s*${farbe}\\s*;`, 'i'), `Variable fehlt für ${farbe}`);
  }

  const farbwert = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|\b(white|black|red|maroon|crimson)\b/i;
  const ausserhalb = css.replace(bloecke[0][0], '');
  assert.doesNotMatch(ausserhalb, farbwert, 'Farbwert ausserhalb des :root-Blocks');
  assert.doesNotMatch(lesen('src/index.html'), farbwert, 'Farbwert im HTML');
  for (const datei of readdirSync(new URL('../src/', import.meta.url)).filter((d) => d.endsWith('.js'))) {
    assert.doesNotMatch(lesen(`src/${datei}`), farbwert, `Farbwert im JavaScript: ${datei}`);
  }
});

test('Spec 006, Kriterium 5: geschrieben wird genau ein set auf rueckmeldung/<datum>_<id>, nur nach «Feedback speichern», plan nie', async () => {
  const { isoAusDatum } = await import('../src/datum.js');
  const heute = isoAusDatum(new Date());
  const plan = Object.freeze({
    schema: 1,
    einheiten: Object.freeze([{
      id: 'erfunden-kraft',
      datum: heute,
      art: 'kraft',
      titel: 'Erfundene Kraft',
      schritte: [
        { text: 'Erfundenes Drücken', uebung: 'erfunden-druecken', runden: 3, wiederholungen: { von: 6, bis: 8 }, gewicht: { kg: 40 }, steigerung: 2.5 },
        { text: 'Erfundenes Rudern', uebung: 'erfunden-rudern', runden: 3, wiederholungen: { von: 8, bis: 10 }, gewicht: { kg: 30 } },
      ],
    }]),
  });
  const planSnap = Object.freeze({ exists: true, metadata: { fromCache: false }, data: () => plan });
  const { claude, schreiben, gelesen, inhalte } = claudeMitSpeicher(planSnap, undefined, { rueckmeldungSetzen: true });
  const { dokument, fehler } = skriptAusfuehren({ claude });
  await warten();
  const training = dokument.getElementById('training');
  const mitKlasse = (klasse) => training.finden((e) => e.classList.contains(klasse));
  const knopfMitText = (text) => training.finden((e) => e.tagName === 'BUTTON' && e.textContent === text)[0];
  const speichern = () => mitKlasse('formular')[0].finden((e) => e.classList.contains('hauptknopf'))[0].click();
  const notizTippen = (text) => {
    const notiz = mitKlasse('notiz')[0];
    notiz.value = text;
    notiz.ausloesen('input');
  };

  mitKlasse('feedback-knopf')[0].click();
  speichern(); // ohne Anstrengung
  await warten();
  assert.deepEqual(schreiben, [], '«Feedback speichern» ohne Anstrengung schreibt nichts');
  mitKlasse('skala-wert')[6].click();
  notizTippen('Erfundene Notiz');
  // Stilles Neuladen: Seite versteckt und wieder sichtbar
  for (const zustand of ['hidden', 'visible']) {
    dokument.visibilityState = zustand;
    dokument.ausloesen('visibilitychange');
  }
  await warten();
  knopfMitText('Abbrechen').click();
  knopfMitText('Verwerfen').click(); // 6-5b: mit Eingaben fragt «Abbrechen» zuerst
  await warten();
  assert.deepEqual(schreiben, [], 'Öffnen, Tippen, Neuladen, Abbrechen und Verwerfen schreiben nichts');

  mitKlasse('feedback-knopf')[0].click();
  mitKlasse('skala-wert')[6].click();
  mitKlasse('uebung')[0].finden((e) => e.classList.contains('ergebnis'))[2].click(); // alle Sätze 8
  notizTippen('Erfundene Notiz');
  speichern();
  speichern(); // doppeltes Tippen
  await warten();
  await warten();

  const schluessel = `rueckmeldung/${heute}_erfunden-kraft`;
  assert.deepEqual(schreiben, [`set ${schluessel}`], 'genau ein set');
  assert.ok(schreiben.every((s) => !/^(update|delete|add|batch) /.test(s) && !s.includes('plan')));
  assert.ok(gelesen.some((p) => p.startsWith('plan/')), 'aus plan wird gelesen, das bleibt erlaubt');
  // Der Inhalt: nur die Übung mit Ergebnis, das vorausgefüllte Rudern ohne Ergebnis nicht (Kriterium 4)
  const [inhalt] = inhalte;
  assert.match(inhalt.gespeichert, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/);
  const { gespeichert: _zeit, ...rest } = inhalt;
  assert.deepEqual(rest, {
    schema: 1,
    datum: heute,
    einheitId: 'erfunden-kraft',
    titel: 'Erfundene Kraft',
    art: 'kraft',
    ausweich: false,
    anstrengung: 7,
    schmerzen: false,
    notiz: 'Erfundene Notiz',
    uebungen: [{ uebung: 'erfunden-druecken', name: 'Erfundenes Drücken', kg: 40, von: 6, bis: 8, ergebnis: 'oben' }],
  });
  assert.equal(mitKlasse('formular').length, 0, 'nach dem Speichern zu');
  assert.deepEqual(fehler, [], 'nichts in der Konsole');
});
