// Was Can vom Holen sieht (Spec 008, Abschnitt 6): die Statuszeile unter der Woche und der Teil
// «Dein Coach», solange der Text noch fehlt. Nur Bauteile, ohne Zustand. Alles als Text, nie als HTML.
import { COACH_TITEL } from './auswertung.js';
import { NOCHMALS_KNOPF } from './training.js';

export const HOLT_SATZ = 'Neue Trainings werden geholt.';
/** Die drei Fehlersätze nach dem Grund aus holen.js. Nur beim allgemeinen Fehler gibt es den Knopf. */
export const HOLEN_FEHLER = Object.freeze({
  verbindung: 'Garmin ist nicht verbunden. Prüfe athletedata in den Einstellungen von Claude.',
  erlaubnis: 'CanDo darf deine Trainings nicht lesen. Erlaube athletedata, wenn Claude danach fragt.',
  allgemein: 'Neue Trainings lassen sich gerade nicht laden.',
});
export const HOLEN_NOCHMALS = NOCHMALS_KNOPF;
export const HOLEN_NOCHMALS_VORLESEN = ', neue Trainings holen';
export const COACH_SCHREIBT = 'Dein Coach schreibt noch.';
export const COACH_OHNE_TEXT = 'Dein Coach hat gerade keinen Text.';

function element(dokument, tag, klasse, text) {
  const neu = dokument.createElement(tag);
  if (klasse) neu.className = klasse;
  if (text !== undefined) neu.textContent = text;
  return neu;
}

/**
 * Inhalt der Statuszeile für einen Stand aus holen.js: { zustand: 'holt' | 'still' | 'fehler', grund }.
 * Ergebnis: { teile: Element[], fehler: boolean, knopf: Element | null }. «nochmals» kommt beim Tippen
 * auf «Nochmals versuchen». Ein unbekannter Grund gilt als allgemeiner Fehler.
 */
export function holenStatusBauen(dokument, stand, nochmals) {
  if (stand?.zustand === 'holt') return { teile: [element(dokument, 'p', 'holen-satz', HOLT_SATZ)], fehler: false, knopf: null };
  if (stand?.zustand !== 'fehler') return { teile: [], fehler: false, knopf: null };
  const grund = Object.hasOwn(HOLEN_FEHLER, stand.grund) ? stand.grund : 'allgemein';
  // Ruhiger Kasten in Bernstein, mit «!» und Wort (Leitsätze 10 und 12). Vorlesegeräte hören «Hinweis:».
  const kasten = element(dokument, 'div', 'warnung holen-fehler');
  const satz = element(dokument, 'p', 'warn-satz holen-fehler-satz');
  satz.append(element(dokument, 'span', 'nur-vorlesen', 'Hinweis: '), HOLEN_FEHLER[grund]);
  kasten.append(satz);
  let knopf = null;
  if (grund === 'allgemein') {
    knopf = element(dokument, 'button', 'holen-knopf');
    knopf.type = 'button';
    knopf.append(HOLEN_NOCHMALS, element(dokument, 'span', 'nur-vorlesen', HOLEN_NOCHMALS_VORLESEN));
    knopf.addEventListener('click', () => nochmals());
    kasten.append(knopf);
  }
  return { teile: [kasten], fehler: true, knopf };
}

/**
 * «Dein Coach» ohne Text: «Dein Coach schreibt noch.» oder, wenn keiner kam, «Dein Coach hat gerade
 * keinen Text.» an derselben Stelle und gleich hoch.
 * @param {'schreibt' | 'ohne-text'} zustand
 */
export function coachWartetElement(dokument, zustand) {
  const karte = element(dokument, 'div', 'coach coach--wartet');
  karte.append(
    element(dokument, 'h4', 'coach-titel', COACH_TITEL),
    element(dokument, 'p', 'coach-warten', zustand === 'schreibt' ? COACH_SCHREIBT : COACH_OHNE_TEXT),
  );
  return karte;
}
