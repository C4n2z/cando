// Fotografiert die gebaute Seite in vier Grössen mit dem installierten Edge.
// Das Netz ist gesperrt: Jede Anfrage wird abgebrochen und lässt den Befehl scheitern.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bauen } from './bauen.js';

const GROESSEN = [
  { name: 'handy-schmal', width: 320, height: 640 },
  { name: 'handy', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1440, height: 900 },
];

const ordner = fileURLToPath(new URL('../screenshots/', import.meta.url));

const seite = await bauen();
mkdirSync(ordner, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const probleme = [];
try {
  for (const groesse of GROESSEN) {
    const kontext = await browser.newContext({
      viewport: { width: groesse.width, height: groesse.height },
      offline: true,
    });
    await kontext.route('**/*', (route) => {
      probleme.push(`${groesse.name}: Anfrage gesperrt: ${route.request().url()}`);
      return route.abort();
    });
    const tab = await kontext.newPage();
    tab.on('pageerror', (fehler) => probleme.push(`${groesse.name}: ${fehler.message}`));
    tab.on('console', (meldung) => {
      if (meldung.type() === 'error') probleme.push(`${groesse.name}: ${meldung.text()}`);
    });
    await tab.setContent(seite, { waitUntil: 'load' });

    const breiter = await tab.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    if (breiter) probleme.push(`${groesse.name}: Seite ist breiter als das Fenster`);

    const datei = `${ordner}startseite__${groesse.name}.png`;
    await tab.screenshot({ path: datei });
    console.log(`Bild: screenshots/startseite__${groesse.name}.png`);
    await kontext.close();
  }
} finally {
  await browser.close();
}

if (probleme.length > 0) {
  console.error(`Probleme gefunden:\n${probleme.join('\n')}`);
  process.exitCode = 1;
}
