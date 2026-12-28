import { isoAusDatum } from './datum.js';
import { startseiteAufbauen } from './startseite.js';
import { testdatenErstellen } from './testdaten.js';
import { umgebungErkennen } from './umgebung.js';

document.documentElement.dataset.umgebung = umgebungErkennen(globalThis);

// Nur das Screenshot-Skript setzt «candoTestfall», um fehlende Daten zu zeigen.
// Unbekannte Werte gelten als «normal».
const FAELLE = [
  'normal', 'ohne-tagesform', 'ohne-empfehlung', 'ohne-plan', 'ohne-zustand', 'ohne-kartenwerte',
  'runde-mit-teilen', 'lange-stufe', 'ohne-schritte', 'gemischt', 'kurs-ohne-schritte', 'zu-neu',
];
const fall = FAELLE.includes(globalThis.candoTestfall) ? globalThis.candoTestfall : 'normal';

const heute = isoAusDatum(new Date());
startseiteAufbauen(document, testdatenErstellen(heute, fall), heute);
