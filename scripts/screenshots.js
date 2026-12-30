// Fotografiert die gebaute Seite in vier Grössen mit dem installierten Edge.
// Das Netz ist gesperrt: Jede Anfrage wird abgebrochen und lässt den Befehl scheitern.
// Die Uhr steht fest auf Donnerstag, 31. Dezember 2026, damit vergangene und
// kommende Tage vorkommen. Alle Werte sind erfundene Testdaten.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ERFUNDENE_KARTE, testdatenErstellen } from '../src/testdaten.js';
import { bauen } from './bauen.js';
import { testbildLesen } from './server.js';

// Spec 007, 7-5: Die Seite läuft unter einer erfundenen lokalen Adresse, damit das relative Kartenbild
// «kartenbilder/…» geladen werden kann. Beides kommt aus diesem Skript, nichts geht ins Netz.
const ADRESSE = 'http://cando.lokal/';
const KARTENBILD = /^http:\/\/cando\.lokal\/kartenbilder\/([a-z0-9-]+\.png)$/;

const GROESSEN = [
  { name: 'handy-schmal', width: 320, height: 640 },
  { name: 'handy', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1440, height: 900 },
];

const FESTE_ZEIT = new Date(2026, 11, 31, 9, 0);
// Für «Kurs fällt aus?»: Der Kurs liegt am Mittwoch, der Knopf steht nur heute und an kommenden Tagen.
const MITTWOCH = new Date(2026, 11, 30, 9, 0);
const DIENSTAG = new Date(2026, 11, 29, 9, 0);
const tagWaehlen = (iso) => (tab) => tab.click(`.tag[data-datum="${iso}"]`);
const aufklappen = (iso) => async (tab) => {
  await tagWaehlen(iso)(tab);
  await tab.click('.hauptknopf');
};

// Nachgebautes «claude» für die Ansichten im Artefakt. Der Plan sind dieselben erfundenen Testdaten.
// laden: keine Antwort, fehler: kein Datenspeicher, fehlt: kein Dokument, plan: Plan da.
// Spec 006, 6-4c: feedback-laden und feedback-ladefehler betreffen die Rückmeldungen, speichern-…
// das Schreiben (set). Bei speichern-spaet kommt die Antwort erst mit globalThis.candoAntwort().
const planText = (fall) => JSON.stringify(testdatenErstellen('2026-12-31', fall).plan).replace(/</g, '\\u003c');
const TESTPLAN = planText('normal');
// Spec 006, 6-6: Krafteinheit mit Übungen, damit der Ladefehler der Rückmeldungen bei den Gewichten steht
const KRAFTPLAN = planText('kraft-uebungen');
/**
 * Datenspeicher mit Plan. «abfrage» liefert die Rückmeldungen (leer), «setzen» ist set().
 * Spec 007: «auswertungen» liefert die Sammlung «auswertung» (leer), «karten» die Sammlung «karten» (leer).
 */
function mitPlan({
  abfrage = 'async () => ({ docs: [], metadata: { fromCache: false } })', setzen = 'async () => {}', plan = TESTPLAN,
  auswertungen = 'async () => ({ docs: [], metadata: { fromCache: false } })',
  karten = 'async () => ({ docs: [], metadata: { fromCache: false } })',
} = {}) {
  return `async () => ({
    doc: () => ({ get: async () => ({ exists: true, data: () => Object.freeze(${plan}) }), set: ${setzen} }),
    collection: (p) => { const a = { where: () => a, get: p === 'auswertung' ? ${auswertungen} : p === 'karten' ? ${karten} : ${abfrage} }; return a; },
  })`;
}
/** Antwort von get() mit diesen Dokumenten ({ id, daten }), als Text für den Nachbau. */
const antwortMit = (dokumente) => `async () => ({ docs: ${JSON.stringify(dokumente).replace(/</g, '\\u003c')}
  .map((d) => ({ id: d.id, exists: true, data: () => d.daten })), metadata: { fromCache: false } })`;
// Spec 007, 7-5: die erfundenen Auswertungen und das erfundene Kartenbild im Datenspeicher
const AUSWERTUNGEN = antwortMit(testdatenErstellen('2026-12-31', 'auswertung').auswertungen
  .map((e) => ({ id: e.schluessel.slice('auswertung/'.length), daten: e.daten })));
const KARTEN = antwortMit([{ id: 'erfunden-atlantik', daten: ERFUNDENE_KARTE }]);
// Ein Kartenbild, das es nicht gibt: Es lädt nicht, die Linie bleibt allein
const KARTEN_BILD_FEHLT = antwortMit([{ id: 'erfunden-atlantik', daten: { ...ERFUNDENE_KARTE, bild: 'kartenbilder/erfunden-fehlt.png' } }]);
const DATENSPEICHER = {
  laden: '() => new Promise(() => {})',
  fehler: 'async () => null',
  fehlt: 'async () => ({ doc: () => ({ get: async () => ({ exists: false }) }) })',
  plan: mitPlan(),
  'feedback-laden': mitPlan({ abfrage: '() => new Promise(() => {})' }),
  'feedback-ladefehler': mitPlan({ abfrage: "async () => { throw new Error('erfunden'); }" }),
  'speichern-laeuft': mitPlan({ setzen: '() => new Promise(() => {})' }),
  'speichern-fehler': mitPlan({ setzen: "async () => { throw new Error('erfunden'); }" }),
  'gewichte-ladefehler': mitPlan({ plan: KRAFTPLAN, abfrage: "async () => { throw new Error('erfunden'); }" }),
  'speichern-spaet': mitPlan({ setzen: '() => new Promise((ja) => { globalThis.candoAntwort = ja; })' }),
  // Spec 007: Die Auswertungen lassen sich nicht laden
  'auswertung-ladefehler': mitPlan({ auswertungen: "async () => { throw new Error('erfunden'); }" }),
  'auswertung-karte': mitPlan({ auswertungen: AUSWERTUNGEN, karten: KARTEN }),
  'auswertung-bild-fehlt': mitPlan({ auswertungen: AUSWERTUNGEN, karten: KARTEN_BILD_FEHLT }),
};
// Spec 006, 6-7: nachgebautes «dictation». Mit globalThis.candoDiktat spielt das Skript die Plattform
// (sagen, vorlaeufig). da: geht, fehler: start() scheitert, weg: abgelehnt, haengt: stop() antwortet nie.
const diktatNachbau = (art) => `(() => {
  const z = { s: [], f: [], p: [] };
  let st = 'idle';
  const setzen = (s, r) => { st = s; z.s.forEach((fn) => fn(r ? { state: s, reason: r } : { state: s })); };
  globalThis.candoDiktat = {
    sagen: (t) => z.f.forEach((fn) => fn({ text: t })),
    vorlaeufig: (t) => z.p.forEach((fn) => fn({ text: t })),
  };
  return {
    start: async () => {
      ${art === 'fehler' ? "throw { code: 'upstream_error', message: 'erfunden' };" : ''}
      ${art === 'weg' ? "throw { code: 'not_granted', message: 'erfunden' };" : ''}
      setzen('starting'); setzen('listening');
    },
    stop: () => { setzen('finishing'); ${art === 'haengt' ? 'return new Promise(() => {});' : "setzen('idle', 'stopped'); return Promise.resolve();"} },
    active: () => st !== 'idle',
    onState: (fn) => { z.s.push(fn); return () => {}; },
    onFinal: (fn) => { z.f.push(fn); return () => {}; },
    onPartial: (fn) => { z.p.push(fn); return () => {}; },
  };
})()`;
// use(name): «dictation» liefert den Nachbau oder null, alles andere den Datenspeicher
const artefaktSkript = (art, diktat) => `<script>globalThis.claude = { use: (name) => (name === 'dictation'
  ? Promise.resolve(${diktat ? diktatNachbau(diktat) : 'null'}) : (${DATENSPEICHER[art]})()) };</script>`;
const warten = (auswahl) => (tab) => tab.waitForSelector(auswahl);
// Spec 006: Formular «Feedback». Erster Knopf «Feedback geben» des gewählten Tags.
const feedbackOeffnen = async (tab) => tab.click('.feedback-knopf');
const anstrengungWaehlen = (wert) => (tab) => tab.click(`.skala-wert:nth-child(${wert})`);
const feedbackSpeichern = (tab) => tab.click('.formular .hauptknopf');
// Im Artefakt: warten, bis die Rückmeldungen da sind, dann wie lokal öffnen und Anstrengung 7 wählen
const artefaktAusfuellen = async (tab) => {
  await tab.waitForSelector('.feedback-knopf:not(.feedback-knopf--gesperrt)');
  await feedbackOeffnen(tab);
  await anstrengungWaehlen(7)(tab);
  await tab.fill('.notiz', 'Erfundene Notiz');
};
// Dienstag (vergangen): Krafteinheit der Fälle «kraft-uebungen» und «kraft-vorschlag»
const kraftOeffnen = async (tab) => {
  await tagWaehlen('2026-12-29')(tab);
  await feedbackOeffnen(tab);
};
// Spec 007: Tag wählen und «Auswertung ansehen» der ersten Einheit mit Auswertung
const auswertungOeffnen = (iso) => async (tab) => {
  await tagWaehlen(iso)(tab);
  await tab.click('.auswertung-knopf');
  await tab.waitForSelector('.auswertung:not([hidden])');
};
/** Wartet, bis das Kartenbild geladen ist (fürs Bild); lädt es nicht, bricht das Skript ab. */
const bildGeladen = (tab) => tab.evaluate(() => new Promise((fertig, fehler) => {
  const href = document.querySelector('.karte-foto')?.getAttribute('href');
  const probe = new Image();
  probe.onload = () => fertig();
  probe.onerror = () => fehler(new Error(`Kartenbild lädt nicht: ${href}`));
  probe.src = href;
}));
// Spec 006, 6-5b1: «Abbrechen» unter dem Hauptknopf (nicht «Verwerfen», das dieselbe Klasse hat)
const abbrechenKlicken = (tab) => tab.click('.formular-abbrechen:text-is("Abbrechen")');
/** Steht die Frage mit genau diesem Satz? Sonst bricht das Skript ab. */
const satzPruefen = async (tab, satz) => {
  await tab.waitForSelector('.nachfrage:not([hidden])');
  const text = await tab.textContent('.nachfrage-satz');
  if (text !== satz) throw new Error(`Nachfrage: «${text}» statt «${satz}»`);
};
/** Ist der Fokus auf «auswahl»? Sonst bricht das Skript mit «meldung» ab. */
const fokusPruefen = async (tab, auswahl, meldung) => {
  if (!(await tab.evaluate((a) => document.activeElement.matches(a), auswahl))) throw new Error(meldung);
};

// «fall» wählt erfundene Testdaten mit fehlenden Werten (siehe src/app.js).
// «schritt» klickt oder tippt nach dem Laden, zum Beispiel auf einen Tag.
// «uhr» stellt ein anderes Datum als FESTE_ZEIT ein.
// «artefakt» lässt die Seite wie im Artefakt laufen, mit DATENSPEICHER[artefakt].
// «diktat» baut im Artefakt «dictation» nach (siehe diktatNachbau), «touch» macht ein Gerät mit Touch.
// «sichtfenster» fotografiert nur den sichtbaren Ausschnitt statt der ganzen Seite.
// «hoeheMax» misst bei 390 px Breite vom Körperbild bis zur letzten Zeile (Spec 005, Kriterium 1).
const ANSICHTEN = [
  { name: 'startseite' },
  { name: 'artefakt-laden', artefakt: 'laden', schritt: warten('.training-titel') },
  { name: 'artefakt-fehler', artefakt: 'fehler', schritt: warten('.warnung') },
  { name: 'artefakt-fehlt', artefakt: 'fehlt', schritt: warten('.training-satz') },
  { name: 'artefakt-plan', artefakt: 'plan', schritt: warten('.hauptknopf') },
  // Tastatur: «Nochmals versuchen» mit Enter, nach dem neuen Fehler liegt der Fokus wieder auf dem Knopf
  {
    name: 'artefakt-nochmals-fokus',
    artefakt: 'fehler',
    schritt: async (tab) => {
      await tab.waitForSelector('.warnung');
      await tab.focus('.hauptknopf');
      await tab.keyboard.press('Enter');
      await tab.waitForSelector('.warnung');
      if (!(await tab.evaluate(() => document.activeElement.matches('.hauptknopf')))) {
        throw new Error('artefakt-nochmals-fokus: Fokus liegt nicht auf «Nochmals versuchen»');
      }
    },
  },
  { name: 'anderer-tag', schritt: tagWaehlen('2026-12-30') },
  { name: 'ausgelassen', schritt: tagWaehlen('2026-12-29') },
  { name: 'geplant', schritt: tagWaehlen('2027-01-01') },
  { name: 'keine-daten', fall: 'ohne-zustand', schritt: tagWaehlen('2026-12-28') },
  { name: 'training-offen', schritt: aufklappen('2026-12-31') },
  { name: 'training-offen-zwei', schritt: aufklappen('2026-12-30') },
  { name: 'ruhetag', schritt: tagWaehlen('2027-01-02') },
  { name: 'kopf-ohne-daten', fall: 'ohne-tagesform' },
  { name: 'kopf-ohne-empfehlung', fall: 'ohne-empfehlung' },
  { name: 'ohne-plan', fall: 'ohne-plan' },
  { name: 'plan-zu-neu', fall: 'zu-neu' },
  { name: 'training-offen-schwelle', schritt: aufklappen('2026-12-28') },
  { name: 'training-offen-kraft', schritt: aufklappen('2026-12-29') },
  { name: 'training-runde-mit-teilen', fall: 'runde-mit-teilen', schritt: aufklappen('2026-12-30') },
  { name: 'training-lange-stufe', fall: 'lange-stufe', schritt: aufklappen('2026-12-30') },
  { name: 'training-lange-namen', fall: 'lange-namen', schritt: aufklappen('2026-12-30') },
  // Spec 005: Runde mit fünf Teilen, Ein- und Auslaufen und Körperbild, sechs Bereiche bei «Etwas»
  { name: 'training-koerperbild', fall: 'runde-mit-koerperbild', schritt: aufklappen('2026-12-30'), hoeheMax: 900 },
  {
    name: 'training-warum-offen',
    schritt: async (tab) => {
      await aufklappen('2026-12-28')(tab);
      await tab.click('.warum-knopf');
    },
  },
  { name: 'ohne-schritte', fall: 'ohne-schritte', schritt: tagWaehlen('2026-12-30') },
  { name: 'training-gemischt', fall: 'gemischt', schritt: aufklappen('2026-12-30') },
  { name: 'karten-ohne-daten', fall: 'ohne-kartenwerte' },
  { name: 'kurs-heute', uhr: MITTWOCH },
  { name: 'kurs-kommend', uhr: DIENSTAG, schritt: tagWaehlen('2026-12-30') },
  {
    name: 'ausweich-offen',
    uhr: MITTWOCH,
    schritt: async (tab) => {
      await tab.click('.hauptknopf');
      await tab.click('.ausweich-knopf');
    },
  },
  { name: 'kurs-ohne-schritte', uhr: MITTWOCH, fall: 'kurs-ohne-schritte' },
  // Tastatur: «Kurs fällt aus?» mit Enter, danach liegt der Fokus auf «Zurück zum Kurs»
  {
    name: 'ausweich-fokus',
    uhr: MITTWOCH,
    schritt: async (tab) => {
      await tab.focus('.tag[data-datum="2027-01-03"]');
      // Zuerst «Feedback geben», dann «Kurs fällt aus?» (Spec 006)
      await tab.keyboard.press('Tab');
      await fokusPruefen(tab, '.feedback-knopf', 'ausweich-fokus: Fokus liegt nicht zuerst auf «Feedback geben»');
      await tab.keyboard.press('Tab');
      if (!(await tab.evaluate(() => document.activeElement.matches('.ausweich-knopf')))) {
        throw new Error('ausweich-fokus: Fokus liegt nicht auf «Kurs fällt aus?»');
      }
      await tab.keyboard.press('Enter');
      if (!(await tab.evaluate(() => document.activeElement.matches('.ausweich-knopf')
        && document.activeElement.textContent.startsWith('Zurück zum Kurs')))) {
        throw new Error('ausweich-fokus: Fokus liegt nach dem Wechsel nicht auf «Zurück zum Kurs»');
      }
    },
  },
  // Tastatur: dreimal Tab führt zum Mittwoch, die Tage sind die ersten Knöpfe
  { name: 'startseite-fokus', schritt: async (tab) => { for (let i = 0; i < 3; i += 1) await tab.keyboard.press('Tab'); } },
  // Tastatur: vom Sonntag mit Tab über «Feedback geben» weiter auf den Hauptknopf
  {
    name: 'training-fokus',
    schritt: async (tab) => {
      await tab.focus('.tag[data-datum="2027-01-03"]');
      await tab.keyboard.press('Tab');
      await fokusPruefen(tab, '.feedback-knopf', 'training-fokus: Fokus liegt nicht zuerst auf «Feedback geben»');
      await tab.keyboard.press('Tab');
      if (!(await tab.evaluate(() => document.activeElement.matches('.hauptknopf')))) {
        throw new Error('training-fokus: Fokus liegt nicht auf dem Hauptknopf');
      }
    },
  },
  // Tastatur: «Warum?» und der Quellen-Link zeigen den Fokusrahmen
  {
    name: 'warum-fokus',
    schritt: async (tab) => {
      await aufklappen('2026-12-28')(tab);
      await tab.focus('.hauptknopf');
      await tab.keyboard.press('Tab');
      if (!(await tab.evaluate(() => document.activeElement.matches('.warum-knopf')))) {
        throw new Error('warum-fokus: Fokus liegt nicht auf «Warum?»');
      }
    },
  },
  {
    name: 'quelle-fokus',
    schritt: async (tab) => {
      await aufklappen('2026-12-28')(tab);
      await tab.click('.warum-knopf');
      await tab.focus('.warum-knopf');
      await tab.keyboard.press('Tab');
      if (!(await tab.evaluate(() => document.activeElement.matches('.quelle-link')))) {
        throw new Error('quelle-fokus: Fokus liegt nicht auf dem Quellen-Link');
      }
    },
  },
  // Spec 006, Teil 6-4b1: Formular «Feedback», nur lokal
  { name: 'formular-leer', schritt: feedbackOeffnen },
  {
    name: 'formular-ausgefuellt',
    schritt: async (tab) => {
      await feedbackOeffnen(tab);
      await anstrengungWaehlen(7)(tab);
      await tab.click('.schalter');
      await tab.fill('.notiz', 'Erfundene Notiz: Beine noch etwas müde, sonst gut.');
    },
  },
  {
    name: 'formular-fehler',
    schritt: async (tab) => {
      await feedbackOeffnen(tab);
      await feedbackSpeichern(tab);
      await fokusPruefen(tab, '.skala-wert:first-child', 'formular-fehler: Fokus liegt nicht auf der Anstrengung 1');
    },
  },
  {
    name: 'formular-gespeichert',
    schritt: async (tab) => {
      await feedbackOeffnen(tab);
      await anstrengungWaehlen(7)(tab);
      await feedbackSpeichern(tab);
      await fokusPruefen(tab, '.feedback-knopf', 'formular-gespeichert: Fokus liegt nicht auf «Feedback ändern»');
    },
  },
  {
    name: 'formular-aendern',
    schritt: async (tab) => {
      await tagWaehlen('2026-12-28')(tab);
      await feedbackOeffnen(tab);
    },
  },
  { name: 'formular-kurs', uhr: MITTWOCH, schritt: feedbackOeffnen },
  // Spec 006, Teil 6-4b2: Krafteinheit mit fünf Übungen am Dienstag (langer Name, «pro Hand»)
  { name: 'formular-kraft-leer', fall: 'kraft-uebungen', schritt: kraftOeffnen },
  {
    name: 'formular-kraft-ausgefuellt',
    fall: 'kraft-uebungen',
    schritt: async (tab) => {
      await kraftOeffnen(tab);
      await anstrengungWaehlen(8)(tab);
      const zeilen = tab.locator('.formular .uebung');
      await zeilen.nth(0).locator('.ergebnis').nth(1).click(); // Kreuzheben 102,5 kg geschafft
      await zeilen.nth(1).locator('.kg-feld').fill('52,5');
      await zeilen.nth(1).locator('.ergebnis').nth(2).click();
      await zeilen.nth(2).locator('.kg-feld').fill('40');
      await zeilen.nth(2).locator('.ergebnis').nth(1).click();
      await zeilen.nth(3).locator('.kg-feld').fill('22,5');
      await zeilen.nth(3).locator('.ergebnis').nth(0).click();
      for (let i = 0; i < 12; i += 1) await zeilen.nth(4).getByRole('button', { name: /^Mehr Gewicht/ }).click();
      await zeilen.nth(4).locator('.ergebnis').nth(1).click();
    },
  },
  { name: 'formular-kraft-vorschlag', fall: 'kraft-vorschlag', schritt: kraftOeffnen },
  {
    name: 'formular-kraft-fehler',
    fall: 'kraft-uebungen',
    schritt: async (tab) => {
      await kraftOeffnen(tab);
      await anstrengungWaehlen(8)(tab);
      const zeile = tab.locator('.formular .uebung').nth(1);
      await zeile.locator('.kg-feld').fill('50,25');
      await zeile.locator('.ergebnis').nth(2).click();
      await feedbackSpeichern(tab);
      if (!(await tab.evaluate(() => document.activeElement === document.querySelectorAll('.formular .kg-feld')[1]))) {
        throw new Error('formular-kraft-fehler: Fokus liegt nicht im Feld «Bankdrücken»');
      }
    },
  },
  // Gewichts-Regel von Can: Kreuzheben von 102,5 auf 105 kg geändert, ohne Ergebnis gespeichert
  {
    name: 'formular-kraft-ergebnis-fehlt',
    fall: 'kraft-uebungen',
    schritt: async (tab) => {
      await kraftOeffnen(tab);
      await anstrengungWaehlen(8)(tab);
      const zeile = tab.locator('.formular .uebung').nth(0);
      await zeile.getByRole('button', { name: /^Mehr Gewicht/ }).click();
      await feedbackSpeichern(tab);
      if (!(await tab.evaluate(() => document.activeElement === document.querySelector('.formular .uebung .ergebnis')))) {
        throw new Error('formular-kraft-ergebnis-fehlt: Fokus liegt nicht auf dem ersten Ergebnisknopf von «Kreuzheben»');
      }
    },
  },
  // Spec 006, Teil 6-4c: gesperrter Knopf und Speichern im Artefakt
  { name: 'artefakt-feedback-laden', artefakt: 'feedback-laden', schritt: warten('.feedback-grund') },
  { name: 'artefakt-feedback-ladefehler', artefakt: 'feedback-ladefehler', schritt: warten('.feedback-grund') },
  {
    name: 'artefakt-feedback-gesperrt-fokus',
    artefakt: 'feedback-ladefehler',
    schritt: async (tab) => {
      await tab.waitForSelector('.feedback-grund');
      // Vom letzten Tag (Sonntag) führt Tab ins Training von heute
      await tab.focus('.tag[data-datum="2027-01-03"]');
      await tab.keyboard.press('Tab');
      await fokusPruefen(tab, '.feedback-knopf--gesperrt', 'artefakt-feedback-gesperrt-fokus: Fokus liegt nicht auf dem gesperrten Knopf');
    },
  },
  // Gespeichert im Artefakt: «Erledigt · Anstrengung 7 von 10», Fokus auf «Feedback ändern»
  {
    name: 'artefakt-gespeichert',
    artefakt: 'plan',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await feedbackSpeichern(tab);
      await tab.waitForSelector('.einheit-feedback');
      await fokusPruefen(tab, '.feedback-knopf', 'artefakt-gespeichert: Fokus liegt nicht auf «Feedback ändern»');
    },
  },
  {
    name: 'artefakt-speichern-laeuft',
    artefakt: 'speichern-laeuft',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await feedbackSpeichern(tab);
      await tab.waitForSelector('.formular .hauptknopf:text("Wird gespeichert")');
    },
  },
  {
    name: 'artefakt-speichern-fehler',
    artefakt: 'speichern-fehler',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await feedbackSpeichern(tab);
      await tab.waitForSelector('.speicher-warnung:not([hidden])');
    },
  },
  {
    name: 'artefakt-frueher-gespeichert',
    artefakt: 'speichern-spaet',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await feedbackSpeichern(tab);
      await tab.fill('.notiz', 'Erfundene Notiz, danach geändert');
      await tab.evaluate(() => globalThis.candoAntwort());
      await tab.waitForSelector('.speicher-status:text("Der frühere Stand ist gespeichert.")');
    },
  },
  // Spec 006, Teil 6-5b1: «Eingaben verwerfen?» nach «Abbrechen», mit allen drei Sätzen
  {
    name: 'nachfrage-normal',
    schritt: async (tab) => {
      await feedbackOeffnen(tab);
      await anstrengungWaehlen(7)(tab);
      await tab.fill('.notiz', 'Erfundene Notiz: Beine noch etwas müde, sonst gut.');
      await abbrechenKlicken(tab);
      await satzPruefen(tab, 'Deine Eingaben sind nicht gespeichert.');
    },
  },
  {
    name: 'artefakt-nachfrage-speichern',
    artefakt: 'speichern-laeuft',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await feedbackSpeichern(tab);
      await abbrechenKlicken(tab);
      await satzPruefen(tab, 'Dein Feedback wird gerade gespeichert. Verwerfen schliesst nur das Formular.');
    },
  },
  {
    name: 'artefakt-nachfrage-geaendert',
    artefakt: 'speichern-laeuft',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await feedbackSpeichern(tab);
      await tab.fill('.notiz', 'Erfundene Notiz, danach geändert');
      await abbrechenKlicken(tab);
      await satzPruefen(tab, 'Deine letzten Änderungen sind nicht gespeichert.');
    },
  },
  // Tastatur: Nach «Abbrechen» mit Enter liegt der Fokus (mit Ring) auf der Frage
  {
    name: 'nachfrage-fokus',
    schritt: async (tab) => {
      await feedbackOeffnen(tab);
      await anstrengungWaehlen(7)(tab);
      // Mit Tab von der Notiz über «Feedback speichern» zu «Abbrechen», damit der Ring wie bei Can erscheint
      await tab.focus('.notiz');
      await tab.keyboard.press('Tab');
      await tab.keyboard.press('Tab');
      await fokusPruefen(tab, '.formular-abbrechen', 'nachfrage-fokus: Fokus liegt nicht auf «Abbrechen»');
      await tab.keyboard.press('Enter');
      await fokusPruefen(tab, '.nachfrage:focus-visible', 'nachfrage-fokus: Fokus mit Ring liegt nicht auf der Frage');
      // :focus-visible allein reicht nicht: Eine stärkere Regel kann den Ring trotzdem ausschalten
      const ring = await tab.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      if (ring === 'none') throw new Error('nachfrage-fokus: Die Frage hat den Fokus, aber keinen sichtbaren Ring');
    },
  },
  // Spec 006, Teil 6-5b2: anderer Tag mit Eingaben. Donnerstag bleibt gewählt, die Frage steht mittig.
  // Das Bild zeigt nur den sichtbaren Ausschnitt, also die Stelle, an die die Seite gescrollt hat.
  {
    name: 'nachfrage-anderer-tag',
    sichtfenster: true,
    schritt: async (tab) => {
      await feedbackOeffnen(tab);
      await anstrengungWaehlen(7)(tab);
      await tab.fill('.notiz', 'Erfundene Notiz: Beine noch etwas müde, sonst gut.');
      await tagWaehlen('2026-12-30')(tab);
      await satzPruefen(tab, 'Deine Eingaben sind nicht gespeichert.');
      await fokusPruefen(tab, '.nachfrage', 'nachfrage-anderer-tag: Fokus liegt nicht auf der Frage');
      const gewaehlt = await tab.evaluate(() => document.querySelector('.tag[aria-pressed="true"]')?.dataset.datum);
      if (gewaehlt !== '2026-12-31') throw new Error(`nachfrage-anderer-tag: gewählt ist ${gewaehlt} statt Donnerstag`);
      await tab.waitForTimeout(800); // weiches Scrollen abwarten
      const mitte = await tab.evaluate(() => {
        const r = document.querySelector('.nachfrage').getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      });
      if (!mitte) throw new Error('nachfrage-anderer-tag: die Frage steht nicht ganz im Bild');
    },
  },
  // Spec 006, Teil 6-6: Vorschlag mit Grund, Hinweis nach Schmerzen, Ladefehler bei den Gewichten
  { name: 'training-vorschlag', fall: 'kraft-vorschlag', schritt: aufklappen('2026-12-29') },
  {
    name: 'schmerzen-hinweis',
    fall: 'kraft-schmerzen',
    schritt: async (tab) => {
      await tab.waitForSelector('.schmerz-hinweis');
      // Wo endet «Training ansehen» mit und ohne Hinweis? Ist der Knopf ohne Hinweis ohne Scrollen
      // sichtbar, muss er es auch mit Hinweis bleiben. Die Masse stehen in der Ausgabe.
      // Bei 320 × 640 px steht der Knopf schon ohne Hinweis am unteren Rand: Dort reicht der Platz
      // über dem Training nicht (Spec 006, Abschnitt 3), darum wird dort nur gemessen.
      const mass = await tab.evaluate(() => {
        const knopf = document.querySelector('#training .hauptknopf');
        const hinweis = document.querySelector('.schmerz-hinweis');
        const mit = knopf.getBoundingClientRect().bottom;
        hinweis.style.display = 'none';
        const ohne = knopf.getBoundingClientRect().bottom;
        hinweis.style.display = '';
        return {
          mit: Math.round(mit), ohne: Math.round(ohne), hoehe: innerHeight, breite: innerWidth,
        };
      });
      console.log(`schmerzen-hinweis bei ${mass.breite} × ${mass.hoehe} px: «Training ansehen» endet bei ${mass.mit} px (ohne Hinweis ${mass.ohne} px)`);
      if (mass.breite >= 360 && mass.ohne <= mass.hoehe && mass.mit > mass.hoehe) {
        throw new Error(`schmerzen-hinweis: der Hinweis schiebt «Training ansehen» aus dem Bild (${mass.mit} px, sichtbar ${mass.hoehe} px)`);
      }
    },
  },
  { name: 'training-vorschlag-schmerzen', fall: 'kraft-schmerzen', schritt: aufklappen('2026-12-29') },
  {
    name: 'artefakt-gewichte-ladefehler',
    artefakt: 'gewichte-ladefehler',
    schritt: async (tab) => {
      await tab.waitForSelector('.feedback-grund');
      await aufklappen('2026-12-29')(tab);
      await tab.waitForSelector('.gewichte-fehler');
    },
  },
  // Spec 006, Teil 6-7: Notiz sprechen. Im Artefakt mit nachgebautem «dictation», sonst lokal ohne.
  {
    name: 'artefakt-notiz-sprechen',
    artefakt: 'plan',
    diktat: 'da',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await tab.waitForSelector('.sprechen-knopf:not([hidden])');
    },
  },
  {
    name: 'artefakt-notiz-zuhoeren',
    artefakt: 'plan',
    diktat: 'da',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await tab.click('.sprechen-knopf');
      await tab.waitForSelector('.sprechen-satz:text-is("Ich höre zu.")');
      await tab.evaluate(() => {
        globalThis.candoDiktat.sagen(' Erfundener gesprochener Satz: Beine schwer, Schultern gut.');
        globalThis.candoDiktat.vorlaeufig('und beim Rudern');
      });
      const text = await tab.textContent('.sprechen-knopf');
      if (text !== 'Fertig') throw new Error(`artefakt-notiz-zuhoeren: Knopf heisst «${text}» statt «Fertig»`);
      const notiz = await tab.inputValue('.notiz');
      if (notiz !== 'Erfundene Notiz Erfundener gesprochener Satz: Beine schwer, Schultern gut.') {
        throw new Error(`artefakt-notiz-zuhoeren: Notiz «${notiz}»`);
      }
    },
  },
  // Tastatur: von der Notiz mit Tab auf «Notiz sprechen», mit Enter zu «Fertig»; der Ring bleibt
  {
    name: 'artefakt-notiz-sprechen-fokus',
    artefakt: 'plan',
    diktat: 'da',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await tab.waitForSelector('.sprechen-knopf:not([hidden])');
      await tab.focus('.notiz');
      await tab.keyboard.press('Tab');
      await fokusPruefen(tab, '.sprechen-knopf:focus-visible', 'artefakt-notiz-sprechen-fokus: Fokus mit Ring liegt nicht auf «Notiz sprechen»');
      const ring = await tab.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      if (ring === 'none') throw new Error('artefakt-notiz-sprechen-fokus: kein sichtbarer Ring');
    },
  },
  {
    name: 'artefakt-notiz-fertig-fokus',
    artefakt: 'plan',
    diktat: 'da',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await tab.waitForSelector('.sprechen-knopf:not([hidden])');
      await tab.focus('.notiz');
      await tab.keyboard.press('Tab');
      await tab.keyboard.press('Enter');
      await tab.waitForSelector('.sprechen-satz:text-is("Ich höre zu.")');
      await fokusPruefen(tab, '.sprechen-knopf:focus-visible', 'artefakt-notiz-fertig-fokus: Fokus mit Ring liegt nicht auf «Fertig»');
      const ring = await tab.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      if (ring === 'none') throw new Error('artefakt-notiz-fertig-fokus: kein sichtbarer Ring');
    },
  },
  {
    name: 'artefakt-notiz-sprechen-fehler',
    artefakt: 'plan',
    diktat: 'fehler',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await tab.click('.sprechen-knopf');
      await tab.waitForSelector('#feedback-sprechen-meldung:text-is("Sprechen geht gerade nicht. Du kannst tippen.")');
    },
  },
  {
    name: 'artefakt-notiz-weg',
    artefakt: 'plan',
    diktat: 'weg',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await tab.focus('.sprechen-knopf');
      await tab.keyboard.press('Enter');
      await tab.waitForSelector('.sprechen-hinweis:text-is("Sprechen geht hier nicht. Du kannst tippen.")');
      await fokusPruefen(tab, '.notiz', 'artefakt-notiz-weg: Fokus liegt nicht in der Notiz');
    },
  },
  {
    name: 'artefakt-notiz-voll',
    artefakt: 'plan',
    diktat: 'da',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await tab.fill('.notiz', 'Erfunden. '.repeat(199));
      await tab.click('.sprechen-knopf');
      await tab.waitForSelector('.sprechen-satz:text-is("Ich höre zu.")');
      await tab.evaluate(() => globalThis.candoDiktat.sagen(' Erfundene letzte Worte, die über die Grenze gehen.'));
      await tab.waitForSelector('.sprechen-satz:text-is("Die Notiz ist voll.")');
      await tab.waitForSelector('#feedback-notiz-meldung:text-matches("Zeichen zu viel")');
    },
  },
  {
    name: 'artefakt-notiz-speichern-wartet',
    artefakt: 'plan',
    diktat: 'haengt',
    schritt: async (tab) => {
      await artefaktAusfuellen(tab);
      await tab.click('.sprechen-knopf');
      await tab.waitForSelector('.sprechen-satz:text-is("Ich höre zu.")');
      await feedbackSpeichern(tab);
      await tab.waitForSelector('.formular .hauptknopf:text("Wird gespeichert")');
    },
  },
  // Ohne «dictation» (lokal, wie in Safari oder in der App auf dem Handy), Gerät mit Touch
  {
    name: 'notiz-ohne-diktat',
    touch: true,
    schritt: async (tab) => {
      await feedbackOeffnen(tab);
      await tab.waitForSelector('.sprechen-hinweis:text-is("Zum Sprechen: ins Feld tippen, dann auf das Mikrofon deiner Tastatur.")');
    },
  },
  // Tastatur: Nach «Abbrechen» ist «Feedback geben» wieder da und hat den Fokus
  {
    name: 'formular-abbrechen-fokus',
    fall: 'kraft-uebungen',
    schritt: async (tab) => {
      await kraftOeffnen(tab);
      await tab.focus('.formular-abbrechen');
      await tab.keyboard.press('Enter');
      await fokusPruefen(tab, '.feedback-knopf', 'formular-abbrechen-fokus: Fokus liegt nicht auf «Feedback geben»');
    },
  },
  // Spec 007, Teil 7-3: Auswertung mit Zahlen, Zonen und Coach (Testfall «auswertung», alles erfunden)
  { name: 'auswertung-zu', fall: 'auswertung', schritt: tagWaehlen('2026-12-28') },
  // Spec 007, 7-4 und 7-5: Lauf mit Karte (erfundenes Bild), Puls, Zonen und Pace
  {
    name: 'auswertung-lauf',
    fall: 'auswertung',
    schritt: async (tab) => {
      await auswertungOeffnen('2026-12-28')(tab);
      await tab.waitForSelector('.karte-foto');
      await bildGeladen(tab);
    },
  },
  { name: 'auswertung-kraft', fall: 'auswertung', schritt: auswertungOeffnen('2026-12-29') },
  {
    name: 'auswertung-formular',
    fall: 'auswertung',
    schritt: async (tab) => {
      await auswertungOeffnen('2026-12-29')(tab);
      await tab.click('.auswertung .feedback-knopf');
      await tab.waitForSelector('.auswertung .formular');
    },
  },
  // Spec 008, Teil 8-2: Der erfundene Lauf von heute kommt vom Nachbau von athletedata und erscheint ohne Neuladen
  { name: 'holen-neu', fall: 'holen', schritt: warten('.auswertung-knopf') },
  {
    name: 'holen-neu-offen',
    fall: 'holen',
    schritt: async (tab) => {
      await tab.waitForSelector('.auswertung-knopf');
      await auswertungOeffnen('2026-12-31')(tab);
      // Spec 008, 8-3: der erfundene Text vom Coach kommt an der Stelle von «Dein Coach schreibt noch.»
      await tab.waitForSelector('.auswertung .coach-absatz');
    },
  },
  // Spec 008, Teil 8-4: Statuszeile unter der Woche und «Dein Coach schreibt noch.»
  { name: 'holen-laeuft', fall: 'holen-laeuft', schritt: warten('.holen-satz') },
  { name: 'holen-nicht-verbunden', fall: 'holen-nicht-verbunden', schritt: warten('.holen-fehler') },
  { name: 'holen-nicht-erlaubt', fall: 'holen-nicht-erlaubt', schritt: warten('.holen-fehler') },
  { name: 'holen-fehler', fall: 'holen-fehler', schritt: warten('.holen-knopf') },
  {
    name: 'holen-fehler-fokus',
    fall: 'holen-fehler',
    schritt: async (tab) => {
      await tab.waitForSelector('.holen-knopf');
      // Tastatur: vom Sonntag mit Tab auf «Nochmals versuchen» (die Zeile selbst ist nicht in der Tab-Reihenfolge)
      await tab.focus('.tag[data-datum="2027-01-03"]');
      await tab.keyboard.press('Tab');
      await fokusPruefen(tab, '.holen-knopf', 'holen-fehler-fokus: Fokus liegt nicht auf «Nochmals versuchen»');
    },
  },
  {
    name: 'holen-coach-schreibt',
    fall: 'holen-coach-schreibt',
    schritt: async (tab) => {
      await tab.waitForSelector('.auswertung-knopf');
      await auswertungOeffnen('2026-12-31')(tab);
      await tab.waitForSelector('.auswertung .coach-warten');
    },
  },
  // Kurs mit Auswertung, Mobilität ohne: «Auswertung ansehen» und «Training ansehen» je Hauptaktion ihres Bereichs
  { name: 'auswertung-zwei-einheiten', fall: 'auswertung', schritt: tagWaehlen('2026-12-30') },
  { name: 'auswertung-zwei-einheiten-offen', fall: 'auswertung', schritt: auswertungOeffnen('2026-12-30') },
  // Linie vor «Training ansehen» bei mehreren Einheiten, auch mit aufgeklapptem Training
  {
    name: 'auswertung-zwei-einheiten-training',
    fall: 'auswertung',
    schritt: async (tab) => {
      await tagWaehlen('2026-12-30')(tab);
      await tab.click('[data-fokus="training"]');
      await tab.waitForSelector('#schritte:not([hidden])');
    },
  },
  // Tastatur: Nach «Auswertung schliessen» liegt der Fokus mit sichtbarem Ring auf «Auswertung ansehen»
  {
    name: 'auswertung-zu-fokus',
    fall: 'auswertung',
    sichtfenster: true,
    schritt: async (tab) => {
      await auswertungOeffnen('2026-12-28')(tab);
      await tab.focus('.auswertung-knopf');
      await tab.keyboard.press('Enter');
      await fokusPruefen(tab, '.auswertung-knopf[aria-expanded="false"]', 'auswertung-zu-fokus: Fokus liegt nicht auf «Auswertung ansehen»');
      const ring = await tab.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      if (ring === 'none') throw new Error('auswertung-zu-fokus: kein sichtbarer Fokusring');
    },
  },
  // Regel 6: Der Hinweis nach Schmerzen bleibt über dem Training von heute, auch mit offener Auswertung
  {
    name: 'auswertung-schmerzen',
    fall: 'auswertung-schmerzen',
    schritt: async (tab) => {
      await tab.click('.auswertung-knopf');
      await tab.waitForSelector('.schmerz-hinweis');
    },
  },
  {
    name: 'artefakt-auswertung-ladefehler',
    artefakt: 'auswertung-ladefehler',
    schritt: async (tab) => {
      await tab.waitForSelector('.auswertung-fehler');
      await tagWaehlen('2026-12-28')(tab);
      await tab.waitForSelector('.auswertung-fehler');
    },
  },
  // Spec 007, Teil 7-5: Lauf ohne passendes Kartenbild (ein Punkt liegt ausserhalb): Linie allein
  { name: 'auswertung-ohne-bild', fall: 'auswertung-ohne-bild', schritt: auswertungOeffnen('2026-12-28') },
  // Im Artefakt: «karten» kommt erst beim Aufklappen aus dem Datenspeicher, dann erscheint das Bild
  {
    name: 'artefakt-auswertung-karte',
    artefakt: 'auswertung-karte',
    schritt: async (tab) => {
      await tab.waitForSelector('.hauptknopf');
      await tagWaehlen('2026-12-28')(tab);
      await tab.waitForSelector('.auswertung-knopf');
      await auswertungOeffnen('2026-12-28')(tab);
      await tab.waitForSelector('.karte-foto');
      await bildGeladen(tab);
    },
  },
  // Im Artefakt: Das Kartenbild lädt nicht, Linie und «Start und Ziel» bleiben, die Quelle fällt weg
  {
    name: 'artefakt-auswertung-bild-fehlt',
    artefakt: 'auswertung-bild-fehlt',
    bildFehlt: true,
    schritt: async (tab) => {
      await tab.waitForSelector('.hauptknopf');
      await tagWaehlen('2026-12-28')(tab);
      await tab.waitForSelector('.auswertung-knopf');
      await auswertungOeffnen('2026-12-28')(tab);
      await tab.waitForSelector('.karte-linie');
      await tab.waitForFunction(() => document.querySelector('.karte-foto') === null && document.querySelector('.karte-quelle') === null
        && document.querySelector('.karte-start-text') !== null);
    },
  },
  // Zwei Einheiten mit Ladehinweis: Hinweis, Linie, «Training ansehen»
  {
    name: 'artefakt-auswertung-ladefehler-zwei',
    artefakt: 'auswertung-ladefehler',
    schritt: async (tab) => {
      await tab.waitForSelector('.auswertung-fehler');
      await tagWaehlen('2026-12-30')(tab);
      await tab.waitForSelector('.training-trenner');
    },
  },
];

/**
 * Prüfungen im Browser: Breite, Tippflächen, abgeschnittener Text, Körperbild.
 * Gibt die Probleme zurück und, falls gemessen, die Höhe für Spec 005, Kriterium 1.
 */
function seitePruefen({ hoeheMax = null } = {}) {
  const probleme = [];
  const masse = [];
  const breite = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > breite) probleme.push('Seite ist breiter als das Fenster');

  for (const tag of document.querySelectorAll('.tag')) {
    if (tag.getBoundingClientRect().height < 44) probleme.push(`Tag ${tag.dataset.datum} ist niedriger als 44 px`);
  }
  // Versteckte Knöpfe (zum Beispiel während «Eingaben verwerfen?») lassen sich nicht antippen
  const sichtbar = (e) => e.getClientRects().length > 0;
  for (const knopf of [...document.querySelectorAll('.hauptknopf')].filter(sichtbar)) {
    if (knopf.getBoundingClientRect().height < 52) probleme.push('Hauptknopf ist niedriger als 52 px');
  }
  // Spec 006, Kriterium 9: Tippflächen im Formular und «Feedback geben» mindestens 44 px hoch
  for (const feld of [...document.querySelectorAll('.feedback-knopf, .formular button, .formular textarea, .formular input')].filter(sichtbar)) {
    const r = feld.getBoundingClientRect();
    if (r.height < 44 || r.width < 44) probleme.push(`${feld.className} («${feld.textContent}») ist kleiner als 44 px`);
  }
  // Spec 007, Abschnitt 1: Das offene Formular ersetzt den Knopf seiner Einheit
  for (const formular of document.querySelectorAll('.formular')) {
    if (formular.closest('.einheit')?.querySelector('.feedback-knopf')) {
      probleme.push('Neben dem offenen Formular steht noch «Feedback geben»');
    }
  }
  // Spec 007, Abschnitt 1: pro Einheit höchstens eine sichtbare Hauptaktion (gefüllter Knopf)
  for (const einheit of document.querySelectorAll('.einheit')) {
    const haupt = [...einheit.querySelectorAll('.hauptknopf:not(.hauptknopf--zurueck), .feedback-knopf--haupt')].filter(sichtbar);
    if (haupt.length > 1) probleme.push(`Einheit «${einheit.querySelector('.training-titel').textContent}»: ${haupt.length} Hauptaktionen`);
  }
  // Spec 007, Kriterium 9: Zahl und Einheit bleiben in ihrer Spalte und brechen nicht auseinander
  for (const zahl of [...document.querySelectorAll('.auswertung-zahl')].filter(sichtbar)) {
    const spalte = zahl.getBoundingClientRect();
    for (const teil of zahl.querySelectorAll('.zahl-gross, .zahl-klein')) {
      const r = teil.getBoundingClientRect();
      if (r.right > spalte.right + 0.5 || r.left < spalte.left - 0.5) probleme.push(`Zahl «${teil.textContent}» ragt aus ihrer Spalte`);
      if (teil.getClientRects().length > 1 || r.height > parseFloat(getComputedStyle(teil).lineHeight) * 1.5) {
        probleme.push(`Zahl «${teil.textContent}» bricht um`);
      }
    }
  }
  // Spec 007: Zeiten der Zonen stehen rechtsbündig untereinander
  for (const tabelle of [...document.querySelectorAll('.zonen-tabelle')].filter(sichtbar)) {
    const kanten = [...tabelle.querySelectorAll('tbody .zonen-zeit')].map((z) => z.getBoundingClientRect().right);
    if (Math.max(...kanten) - Math.min(...kanten) > 1) probleme.push('Zeiten der Zonen stehen nicht untereinander');
    if (tabelle.getBoundingClientRect().right > breite + 0.5) probleme.push('Zonen ragen über den Rand');
  }
  // Spec 007, Abschnitt 2: Teile der offenen Auswertung in der Reihenfolge Karte, Puls, Zonen, Pace,
  // Coach, Feedback (Zahlen stehen davor über dem Knopf). Fehlt ein Teil, rücken die anderen nach.
  const REIHENFOLGE = ['karte', 'kurve--puls', 'zonen', 'kurve--pace', 'coach', 'feedback-knopf', 'formular'];
  for (const offen of [...document.querySelectorAll('.auswertung')].filter(sichtbar)) {
    const stellen = [...offen.children].map((k) => REIHENFOLGE.findIndex((klasse) => k.classList.contains(klasse)));
    if (stellen.includes(-1)) probleme.push('Auswertung: unbekannter Teil');
    if (stellen.some((stelle, i) => i > 0 && stelle <= stellen[i - 1])) probleme.push(`Auswertung: Teile nicht in der Reihenfolge der Spec (${stellen.join(', ')})`);
    const zahlen = offen.closest('.einheit').querySelector('.auswertung-zahlen');
    if (!zahlen || zahlen.getBoundingClientRect().bottom > offen.getBoundingClientRect().top) probleme.push('Auswertung: Zahlen stehen nicht vor den Teilen');
  }
  // Spec 007, Kriterium 9: Karte und Kurven bleiben in der Breite, die Karte im Verhältnis 350 zu 260
  for (const bild of [...document.querySelectorAll('.karte-bild, .kurve-bild')].filter(sichtbar)) {
    const r = bild.getBoundingClientRect();
    if (r.left < -0.5 || r.right > breite + 0.5) probleme.push(`${bild.getAttribute('class')} ragt über den Rand`);
    if (bild.matches('.karte-bild') && (Math.abs(r.width / r.height - 350 / 260) > 0.02 || r.width > 520.5)) {
      probleme.push(`Karte ist ${Math.round(r.width)} × ${Math.round(r.height)} statt 350 zu 260 (höchstens 520 breit)`);
    }
  }
  // Wunsch von Can: Die Meldung der Anstrengung steht unter «sehr leicht» und «alles gegeben»
  for (const enden of document.querySelectorAll('.formular .skala-enden')) {
    if (!enden.nextElementSibling?.matches('.meldung')) probleme.push('Meldung der Anstrengung steht nicht unter den Enden der Skala');
  }
  // Die Karte klebt nie an der Zeile darüber (Dauer, Anstrengung oder Hinweis): mindestens 16 px Luft
  for (const karte of document.querySelectorAll('.formular')) {
    const davor = karte.previousElementSibling;
    if (davor && karte.getBoundingClientRect().top - davor.getBoundingClientRect().bottom < 16) {
      probleme.push('Formular steht zu nah an der Zeile darüber');
    }
  }
  // Gewichte: Name und Gewicht überlappen nie, das Gewicht steht in der Zeile ganz rechts
  for (const kopf of document.querySelectorAll('.uebung-kopf')) {
    const name = kopf.querySelector('.uebung-name').getBoundingClientRect();
    const gruppe = kopf.querySelector('.kg-gruppe').getBoundingClientRect();
    const nebeneinander = gruppe.top < name.bottom - 0.5;
    if (nebeneinander && gruppe.left < name.right - 0.5) probleme.push(`Übung «${kopf.textContent}»: Gewicht überlappt den Namen`);
    if (Math.abs(gruppe.right - kopf.getBoundingClientRect().right) > 1) probleme.push(`Übung «${kopf.textContent}»: Gewicht steht nicht rechts`);
  }
  for (const e of document.querySelectorAll('.kopf *, .blatt *')) {
    if (e.closest('.nur-vorlesen, svg') || e.getClientRects().length === 0) continue;
    const r = e.getBoundingClientRect();
    if (r.width <= 1) continue; // nur für Vorlesegeräte
    const name = `${e.tagName.toLowerCase()}.${e.className}`;
    if (r.left < -0.5 || r.right > breite + 0.5) probleme.push(`${name} ragt über den Rand`);
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') {
      probleme.push(`${name} ist abgeschnitten («${e.textContent}»)`);
    }
  }
  // Spec 006, 6-6: «pro Hand» und «Vorschlag» bleiben in der Gewichtsspalte, ragen nie in die Menge
  for (const spalte of document.querySelectorAll('.zeile-gewicht')) {
    if (spalte.getClientRects().length === 0) continue;
    const links = spalte.getBoundingClientRect().left;
    for (const zusatz of spalte.querySelectorAll('.gewicht-zusatz')) {
      if (zusatz.getBoundingClientRect().left < links - 0.5) probleme.push(`«${zusatz.textContent}» ragt aus der Gewichtsspalte`);
    }
  }
  // Spec 005, Kriterium 2: Mengen und Gewichte einer Einheit stehen untereinander, auch im Rahmen
  for (const [nummer, liste] of [...document.querySelectorAll('.schritte-liste')].entries()) {
    if (liste.getClientRects().length === 0) continue;
    for (const [klasse, kante] of [['zeile-menge', 'right'], ['zeile-gewicht', 'left'], ['zeile-gewicht', 'right']]) {
      const kanten = [...liste.querySelectorAll(`.${klasse}`)].map((e) => e.getBoundingClientRect()[kante]);
      if (kanten.length > 1 && Math.max(...kanten) - Math.min(...kanten) > 1) {
        probleme.push(`Einheit ${nummer + 1}: .${klasse} steht nicht untereinander (${kante})`);
      }
    }
  }
  // Spec 005, Abschnitt 1: Menge und Gewicht stehen neben oder direkt unter dem Namen,
  // nie unter km/h oder den ruhigen Angaben
  for (const zeile of document.querySelectorAll('.zeile')) {
    const werte = zeile.querySelector(':scope > .zeile-werte');
    const unten = zeile.querySelector(':scope > .zeile-unten');
    if (!werte || !unten || zeile.getClientRects().length === 0) continue;
    if (werte.getBoundingClientRect().bottom > unten.getBoundingClientRect().top + 0.5) {
      const name = zeile.querySelector('.zeile-name').firstChild.textContent;
      probleme.push(`Zeile «${name}»: Menge steht neben oder unter den ruhigen Angaben`);
    }
  }
  // Spec 005, Abschnitt 3: Jedes Körperbild steht klar bei seiner Einheit, als Erstes
  // oder direkt unter ihrem Titel, mit Worten, Satz und zwei Figuren. Nie ein leeres.
  for (const bild of document.querySelectorAll('.koerperbild')) {
    if (bild.getClientRects().length === 0) continue;
    const vorher = bild.previousElementSibling;
    if (!bild.parentElement.matches('.schritte-einheit') || (vorher && !vorher.matches('.schritte-titel'))) {
      probleme.push('Körperbild steht nicht direkt am Anfang seiner Einheit');
    }
    const worte = bild.querySelector(':scope > .koerperbild-worte');
    const figuren = bild.querySelector(':scope > .koerperbild-figuren');
    if (!worte || worte.querySelectorAll('.koerperbild-zeile').length === 0 || !worte.querySelector('.koerperbild-satz')
      || !figuren || figuren.querySelectorAll('svg').length !== 2) {
      probleme.push('Körperbild ohne Worte, Satz oder Figuren');
      continue;
    }
    // Unter 360 px stehen die Figuren unter den Worten, sonst daneben
    const unter = figuren.getBoundingClientRect().top >= worte.getBoundingClientRect().bottom - 0.5;
    if (unter !== breite < 360) probleme.push(`Körperbild: Figuren stehen ${unter ? 'unter' : 'neben'} den Worten`);
  }
  // Spec 005, Kriterium 1: vom Körperbild bis zur letzten Zeile der Schritte derselben Einheit
  if (hoeheMax !== null && breite === 390) {
    const bilder = [...document.querySelectorAll('.koerperbild')].filter((b) => b.getClientRects().length > 0);
    if (bilder.length === 0) probleme.push('Kriterium 1: kein Körperbild zum Messen');
    for (const bild of bilder) {
      const zeilen = bild.parentElement.querySelectorAll(':scope > .schritte-liste > li');
      const letzte = zeilen[zeilen.length - 1];
      if (!letzte) {
        probleme.push('Kriterium 1: keine Schritte zum Messen');
        continue;
      }
      const hoehe = Math.round(letzte.getBoundingClientRect().bottom - bild.getBoundingClientRect().top);
      masse.push(`Kriterium 1: ${hoehe} px vom Körperbild bis zur letzten Zeile (höchstens ${hoeheMax})`);
      if (hoehe <= 0) probleme.push(`Kriterium 1: Messung ungültig (${hoehe} px), Körperbild steht nicht vor den Schritten`);
      if (hoehe > hoeheMax) probleme.push(`Kriterium 1: ${hoehe} px hoch, höchstens ${hoeheMax} px erlaubt`);
    }
  }
  return { probleme, masse };
}

const ordner = fileURLToPath(new URL('../screenshots/', import.meta.url));

const seite = await bauen();
mkdirSync(ordner, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const probleme = [];
try {
  for (const groesse of GROESSEN) {
    for (const ansicht of ANSICHTEN) {
      const name = `${ansicht.name}__${groesse.name}`;
      const kontext = await browser.newContext({
        viewport: { width: groesse.width, height: groesse.height },
        offline: true,
        hasTouch: ansicht.touch === true,
      });
      // Für fehlende Daten oder das Artefakt: Vorspann nur in diese Kopie der Seite schreiben.
      const vorspann = [
        ansicht.fall ? `<script>globalThis.candoTestfall = ${JSON.stringify(ansicht.fall)};</script>` : '',
        ansicht.artefakt ? artefaktSkript(ansicht.artefakt, ansicht.diktat) : '',
      ].join('');
      const inhalt = vorspann ? seite.replace('<script>', () => `${vorspann}<script>`) : seite;
      // Nur die Seite und die erfundenen Kartenbilder unter der erfundenen Adresse. Jede andere
      // Anfrage lässt den Befehl scheitern (Spec 007, Kriterium 6). Ein Bild, das es nicht gibt: 404.
      await kontext.route('**/*', (route) => {
        const adresse = route.request().url();
        if (adresse === ADRESSE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: inhalt });
        const bild = KARTENBILD.exec(adresse);
        if (bild) {
          const daten = testbildLesen(bild[1]);
          return daten ? route.fulfill({ status: 200, contentType: 'image/png', body: daten }) : route.fulfill({ status: 404, body: '' });
        }
        probleme.push(`${name}: Anfrage gesperrt: ${adresse}`);
        return route.abort();
      });
      const tab = await kontext.newPage();
      tab.on('pageerror', (fehler) => probleme.push(`${name}: ${fehler.message}`));
      tab.on('console', (meldung) => {
        // Das fehlende Kartenbild meldet der Browser selbst als Fehler, nur dort ist das gewollt
        const gewollt = ansicht.bildFehlt && meldung.location().url.includes('/kartenbilder/');
        if (meldung.type() === 'error' && !gewollt) probleme.push(`${name}: ${meldung.text()}`);
      });
      await tab.clock.setFixedTime(ansicht.uhr ?? FESTE_ZEIT);
      await tab.goto(ADRESSE, { waitUntil: 'load' });
      if (ansicht.schritt) await ansicht.schritt(tab);

      const geprueft = await tab.evaluate(seitePruefen, { hoeheMax: ansicht.hoeheMax ?? null });
      for (const problem of geprueft.probleme) probleme.push(`${name}: ${problem}`);
      for (const mass of geprueft.masse) console.log(`${name}: ${mass}`);

      await tab.screenshot({ path: `${ordner}${name}.png`, fullPage: !ansicht.sichtfenster });
      console.log(`Bild: screenshots/${name}.png`);
      await kontext.close();
    }
  }
} finally {
  await browser.close();
}

if (probleme.length > 0) {
  console.error(`Probleme gefunden:\n${probleme.join('\n')}`);
  process.exitCode = 1;
}
