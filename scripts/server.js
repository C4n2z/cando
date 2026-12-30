// Lokale Vorschau: baut zuerst und zeigt dann dist/index.html an.
// Dazu nur die erfundenen Kartenbilder aus testdaten/kartenbilder/ (Spec 007, 7-5), sonst nichts.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { bauen } from './bauen.js';

export const STANDARD_PORT = 3001;
export const ADRESSE = '127.0.0.1';

/** Port aus der Umgebung lesen. Ohne PORT gilt 3001. */
export function portBestimmen(umgebung) {
  const wert = umgebung.PORT;
  if (wert === undefined || wert === '') return STANDARD_PORT;
  const port = Number(wert);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT ist keine gültige Portnummer: «${wert}»`);
  }
  return port;
}

/** Nur diese Form: «/kartenbilder/» + a-z, 0-9 und «-» + «.png» oder «.jpg». Kein Weg aus dem Ordner. */
const KARTENBILD = /^\/kartenbilder\/([a-z0-9-]+\.(png|jpg))$/;
const ARTEN = { png: 'image/png', jpg: 'image/jpeg' };

/** Erfundenes Kartenbild aus testdaten/kartenbilder/ oder null, wenn es die Datei nicht gibt. */
export function testbildLesen(name) {
  try {
    return readFileSync(new URL(`../testdaten/kartenbilder/${name}`, import.meta.url));
  } catch {
    return null;
  }
}

/** Server, der unter / die Seite liefert, unter /kartenbilder/… die erfundenen Bilder und sonst 404. */
export function serverErstellen(seite, bildLesen = testbildLesen) {
  return createServer((anfrage, antwort) => {
    // Den Pfad nur abschneiden, nicht als URL deuten: «//x/» wäre sonst ein
    // Host «x» mit Pfad «/», und «//» liesse new URL abstürzen.
    const pfadname = String(anfrage.url ?? '').split('?')[0];
    if (pfadname === '/' && (anfrage.method === 'GET' || anfrage.method === 'HEAD')) {
      antwort.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      antwort.end(anfrage.method === 'HEAD' ? undefined : seite);
      return;
    }
    const bild = KARTENBILD.exec(pfadname);
    const inhalt = bild && anfrage.method === 'GET' ? bildLesen(bild[1]) : null;
    if (inhalt) {
      antwort.writeHead(200, { 'Content-Type': ARTEN[bild[2]], 'Cache-Control': 'no-store' });
      antwort.end(inhalt);
      return;
    }
    antwort.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    antwort.end('Nicht gefunden');
  });
}

/** Baut, startet den Server und gibt ihn zurück, sobald er lauscht. */
export async function starten(port = portBestimmen(process.env)) {
  const seite = await bauen();
  const server = serverErstellen(seite);
  await new Promise((fertig, fehler) => {
    server.once('error', fehler);
    server.listen(port, ADRESSE, fertig);
  });
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const server = await starten();
  const { port } = server.address();
  console.log(`CanDo läuft auf http://${ADRESSE}:${port}`);
}
