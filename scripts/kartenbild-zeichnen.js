// Zeichnet das erfundene Kartenbild testdaten/kartenbilder/erfunden-atlantik.png (Spec 007, Teil 7-5).
// Nichts darauf ist echt: ruhige Flächen, ein See, ein paar Wege und die erfundene Runde als Weg.
// Nur Node, kein Paket: Das PNG wird von Hand mit zlib geschrieben. Aufruf: node scripts/kartenbild-zeichnen.js
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { ERFUNDENE_KARTE, ERFUNDENE_RUNDE_PX } from '../src/testdaten.js';

const ziel = fileURLToPath(new URL('../testdaten/kartenbilder/erfunden-atlantik.png', import.meta.url));
const B = ERFUNDENE_KARTE.breitePx;
const H = ERFUNDENE_KARTE.hoehePx;
const bild = new Uint8Array(B * H * 3);

const LAND = [233, 238, 226];
const WALD = [214, 228, 205];
const SEE = [196, 222, 238];
const WEG = [255, 255, 255];
const STRASSE = [250, 236, 205];
const HAUS = [222, 220, 216];

function punkt(x, y, farbe) {
  if (x < 0 || y < 0 || x >= B || y >= H) return;
  bild.set(farbe, (Math.floor(y) * B + Math.floor(x)) * 3);
}

function flaeche(bedingung, farbe) {
  for (let y = 0; y < H; y += 1) for (let x = 0; x < B; x += 1) if (bedingung(x, y)) punkt(x, y, farbe);
}

/** Linie mit Dicke zwischen zwei Bildpunkten. */
function linie([x1, y1], [x2, y2], dicke, farbe) {
  const schritte = Math.ceil(Math.hypot(x2 - x1, y2 - y1));
  for (let s = 0; s <= schritte; s += 1) {
    const x = x1 + ((x2 - x1) * s) / schritte;
    const y = y1 + ((y2 - y1) * s) / schritte;
    for (let dy = -dicke; dy <= dicke; dy += 1) {
      for (let dx = -dicke; dx <= dicke; dx += 1) if (dx * dx + dy * dy <= dicke * dicke) punkt(x + dx, y + dy, farbe);
    }
  }
}

flaeche(() => true, LAND);
// Erfundener Wald und See, aus festen Formen
flaeche((x, y) => (x - 130) ** 2 / 110 ** 2 + (y - 120) ** 2 / 80 ** 2 < 1, WALD);
flaeche((x, y) => (x - 600) ** 2 / 90 ** 2 + (y - 430) ** 2 / 70 ** 2 < 1 + Math.sin(x / 15) * 0.08, WALD);
flaeche((x, y) => (x - 380) ** 2 / 70 ** 2 + (y - 255) ** 2 / 45 ** 2 < 1, SEE);
// Erfundene Häuser in einem Raster
for (let gx = 0; gx < 5; gx += 1) {
  for (let gy = 0; gy < 3; gy += 1) {
    const x0 = 520 + gx * 30;
    const y0 = 40 + gy * 34;
    flaeche((x, y) => x >= x0 && x < x0 + 20 && y >= y0 && y < y0 + 22, HAUS);
  }
}
// Erfundene Strassen quer durchs Bild
linie([0, 420], [700, 300], 5, STRASSE);
linie([180, 0], [240, 520], 4, STRASSE);
linie([500, 0], [520, 520], 3, WEG);
linie([0, 230], [262, 262], 2, WEG);
// Die erfundene Runde als Weg
for (let i = 0; i < ERFUNDENE_RUNDE_PX.length - 1; i += 1) linie(ERFUNDENE_RUNDE_PX[i], ERFUNDENE_RUNDE_PX[i + 1], 3, WEG);

// PNG: Kopf, IHDR (RGB, 8 Bit), IDAT (jede Zeile mit Filter 0), IEND
const crcTabelle = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(daten) {
  let c = 0xffffffff;
  for (const byte of daten) c = crcTabelle[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function block(art, daten) {
  const laenge = Buffer.alloc(4);
  laenge.writeUInt32BE(daten.length);
  const inhalt = Buffer.concat([Buffer.from(art, 'ascii'), daten]);
  const pruefsumme = Buffer.alloc(4);
  pruefsumme.writeUInt32BE(crc32(inhalt));
  return Buffer.concat([laenge, inhalt, pruefsumme]);
}
const kopf = Buffer.alloc(13);
kopf.writeUInt32BE(B, 0);
kopf.writeUInt32BE(H, 4);
kopf.set([8, 2, 0, 0, 0], 8);
const zeilen = Buffer.alloc(H * (B * 3 + 1));
for (let y = 0; y < H; y += 1) zeilen.set(bild.subarray(y * B * 3, (y + 1) * B * 3), y * (B * 3 + 1) + 1);
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  block('IHDR', kopf),
  block('IDAT', deflateSync(zeilen, { level: 9 })),
  block('IEND', Buffer.alloc(0)),
]);

mkdirSync(fileURLToPath(new URL('../testdaten/kartenbilder/', import.meta.url)), { recursive: true });
writeFileSync(ziel, png);
console.log(`Gezeichnet: testdaten/kartenbilder/erfunden-atlantik.png (${B}×${H}, ${png.length} Bytes)`);
