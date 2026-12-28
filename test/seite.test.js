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
  const konsole = { error: (...teile) => fehler.push(teile.join(' ')), log() {}, warn() {} };
  vm.runInNewContext(skript, { document: dokument, console: konsole, ...fenster });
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
