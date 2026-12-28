// Baut aus src/ die eine Datei dist/index.html mit CSS und JavaScript darin.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const wurzel = new URL('../', import.meta.url);
const pfad = (relativ) => fileURLToPath(new URL(relativ, wurzel));

export const zielDatei = pfad('dist/index.html');

async function buendeln(eintrag) {
  const ergebnis = await build({
    entryPoints: [pfad(eintrag)],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    target: 'es2020',
    logLevel: 'silent',
  });
  return ergebnis.outputFiles[0].text.trim();
}

/** Setzt CSS und JS in das Gerüst ein. Ohne Sonderbedeutung von «$». */
export function seiteZusammensetzen(geruest, stil, skript) {
  if (/<\/style/i.test(stil)) throw new Error('CSS enthält «</style».');
  if (/<\/script/i.test(skript)) throw new Error('JavaScript enthält «</script».');
  for (const marke of ['/*STIL*/', '/*SKRIPT*/']) {
    if (geruest.split(marke).length !== 2) throw new Error(`Marke ${marke} fehlt oder doppelt.`);
  }
  return geruest.replace('/*STIL*/', () => stil).replace('/*SKRIPT*/', () => skript);
}

export async function bauen() {
  const geruest = readFileSync(pfad('src/index.html'), 'utf8');
  const [stil, skript] = await Promise.all([buendeln('src/stil.css'), buendeln('src/main.js')]);
  const seite = seiteZusammensetzen(geruest, stil, skript);

  rmSync(pfad('dist'), { recursive: true, force: true });
  mkdirSync(pfad('dist'));
  writeFileSync(zielDatei, seite);
  return seite;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await bauen();
  console.log('Gebaut: dist/index.html');
}
