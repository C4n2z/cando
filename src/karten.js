// Regeln für «Meine Karten». Reine Funktionen, ohne Oberfläche.
// Gerechnet wird hier nur das Format und, bei «x von y», der Balken.
// Rennzeit, Tagesform und Einordnung rechnet erst Spec 003.
// Fehlt etwas, steht das ehrlich da: nie eine 0, nie ein ausgedachter Wert.
import { datumMitMonat, istDatum, tageVerschieben } from './datum.js';
import { paceText, zahlText, zeitText } from './format.js';

export const KEINE_DATEN = 'Noch keine Daten';
export const KEINE_EINORDNUNG = 'Noch keine Einordnung.';
export const WOCHE_OHNE_PLAN = 'Keine Einheiten geplant.';

// Hilfen für Zahlen
const istZahl = (x) => typeof x === 'number' && Number.isFinite(x);
// Grösser als 0 erst nach dem Runden auf ganze Einheiten (min, s, kcal): 0.3 min ist nie «0 h 0 min».
const positiv = (x) => istZahl(x) && Math.round(x) > 0;
const nichtNegativ = (x) => istZahl(x) && x >= 0;
const zweistellig = (zahl) => String(zahl).padStart(2, '0');

// zahlText ist nach format.js umgezogen und wird hier weitergereicht.
export { zahlText };

/** Minuten als Stunden und Minuten, zum Beispiel 72 → «1:12». */
function stundeMinute(minuten) {
  const gerundet = Math.round(minuten);
  return `${Math.floor(gerundet / 60)}:${zweistellig(gerundet % 60)}`;
}

/** Anteil von 0 bis 100 aus den Daten. Alles andere ist ungültig: kein Balken, nie begrenzt. */
export function anteilPruefen(anteil) {
  return istZahl(anteil) && anteil >= 0 && anteil <= 100 ? Math.round(anteil) : null;
}

/** Balken aus «x von y», höchstens 100. Mehr als das Ziel ist ein voller Balken, der Wert zeigt die echte Zahl. */
const balkenAus = (ist, ziel) => Math.min(100, Math.round((ist / ziel) * 100));

// «lesen» bekommt die Daten einer Karte und gibt { text, balken, satz } zurück,
// oder null, wenn der Wert fehlt oder ungültig ist.
// balken: 'daten' heisst «Anteil aus den Daten nehmen», sonst eine Zahl oder null.
// satz: nur gesetzt, wenn er fest ist und nicht aus den Daten kommt.
// «herkunft» sagt, ob der Wert gemessen oder geschätzt ist (Leitsatz 17).
export const KARTEN = [
  {
    kennung: 'rennzeit',
    name: 'Rennzeit (geschätzt)',
    herkunft: 'geschätzt',
    mitStand: true,
    balkenBedeutung: 'Wie nah die Schätzung am Ziel ist.',
    fehlt: 'Dafür fehlen Laufdaten. Sie erscheint nach ein paar Läufen mit der Uhr.',
    lesen: ({ vonMin, bisMin }) => {
      if (!positiv(vonMin) || !positiv(bisMin) || vonMin > bisMin) return null;
      const von = stundeMinute(vonMin);
      const bis = stundeMinute(bisMin);
      return { text: von === bis ? `${von} h` : `${von}–${bis} h`, balken: 'daten' };
    },
  },
  {
    kennung: 'schlaf',
    name: 'Schlaf',
    herkunft: 'gemessen',
    mitStand: true,
    balkenBedeutung: 'Schlaf im Vergleich zum eigenen Bedarf.',
    fehlt: 'Schlafdaten fehlen. Trag die Uhr in der Nacht, dann erscheint der Wert.',
    lesen: ({ minuten }) => {
      if (!positiv(minuten)) return null;
      const gerundet = Math.round(minuten);
      return { text: `${Math.floor(gerundet / 60)} h ${gerundet % 60} min`, balken: 'daten' };
    },
  },
  {
    kennung: 'essen',
    name: 'Essen',
    herkunft: 'gemessen',
    mitStand: true,
    balkenBedeutung: 'Gegessene Kalorien im Vergleich zum Tagesziel.',
    fehlt: 'Essen fehlt. Erfasse deine Mahlzeiten, dann erscheint der Wert.',
    lesen: ({ kcal, zielKcal }) => {
      if (!nichtNegativ(kcal) || !positiv(zielKcal)) return null;
      return { text: `${zahlText(kcal)} von ${zahlText(zielKcal)} kcal`, balken: balkenAus(kcal, zielKcal) };
    },
  },
  {
    kennung: 'letzte-woche',
    name: 'Letzte Woche',
    herkunft: 'gemessen',
    mitStand: false, // Der Name sagt schon, von wann der Wert ist.
    balkenBedeutung: 'Trainierte Stunden im Vergleich zu den geplanten.',
    fehlt: 'Trainings fehlen. Zeichne deine Einheiten mit der Uhr auf.',
    lesen: ({ stunden, geplantStunden }) => {
      if (!nichtNegativ(stunden) || !nichtNegativ(geplantStunden)) return null;
      // Eine Woche ohne Plan kann echt sein (Krankheit, Pause). Keine Aufforderung zum Training.
      // Geprüft wird in der Genauigkeit der Anzeige: 0.04 h gilt als «nichts geplant».
      if (zahlText(geplantStunden, 1) === '0,0') return { text: `${zahlText(stunden, 1)} h`, balken: null, satz: WOCHE_OHNE_PLAN };
      return {
        text: `${zahlText(stunden, 1)} von ${zahlText(geplantStunden, 1)} h`,
        balken: balkenAus(stunden, geplantStunden),
      };
    },
  },
  {
    kennung: 'lauftempo',
    name: 'Lauftempo im Rennen',
    herkunft: 'gemessen', // Schnitt der Laufabschnitte im letzten Rennen
    mitStand: true,
    balkenBedeutung: 'Wie nah das Tempo am Zieltempo ist.',
    fehlt: 'Lauftempo fehlt. Zeichne dein nächstes Rennen mit der Uhr auf.',
    lesen: ({ sekundenProKm }) => (positiv(sekundenProKm)
      ? { text: paceText(sekundenProKm), balken: 'daten' } : null),
  },
  {
    kennung: 'laufen-stationen',
    name: 'Laufen nach Stationen',
    herkunft: 'gemessen', // Schnitt der Läufe direkt nach einer Station, letzte Einheit
    mitStand: true,
    balkenBedeutung: 'Wie nah das Tempo nach Stationen am Zieltempo ist.',
    fehlt: 'Laufen nach Stationen fehlt. Zeichne eine Einheit mit Stationen mit der Uhr auf.',
    lesen: ({ sekundenProKm }) => (positiv(sekundenProKm)
      ? { text: paceText(sekundenProKm), balken: 'daten' } : null),
  },
  {
    kennung: 'lunges',
    name: 'Lunges',
    herkunft: 'gemessen', // Zeit für die Station, letzte Einheit
    mitStand: true,
    balkenBedeutung: 'Wie nah die Zeit an der Zielzeit ist.',
    fehlt: 'Lunges fehlen. Zeichne eine Einheit mit Stationen mit der Uhr auf.',
    lesen: ({ sekunden }) => (positiv(sekunden)
      ? { text: zeitText(sekunden), balken: 'daten' } : null),
  },
];

const NACH_KENNUNG = new Map(KARTEN.map((karte) => [karte.kennung, karte]));

/** Standardauswahl: alle Karten in Katalogreihenfolge, die ersten vier sichtbar. Jedes Mal eine neue Liste. */
export function standardAuswahl() {
  return KARTEN.map((karte, i) => ({ kennung: karte.kennung, sichtbar: i < 4 }));
}

/**
 * «Stand: heute», «Stand: gestern», «Stand: 14. Dezember» (in einem anderen Jahr mit Jahr).
 * Fehlt das Datum, ist es ungültig oder liegt es nach heute: «Stand: unbekannt». Nie wird «heute» erfunden.
 */
export function standText(datumIso, heuteIso) {
  if (!istDatum(datumIso) || datumIso > heuteIso) return 'Stand: unbekannt';
  if (datumIso === heuteIso) return 'Stand: heute';
  if (datumIso === tageVerschieben(heuteIso, -1)) return 'Stand: gestern';
  return `Stand: ${datumMitMonat(datumIso, datumIso.slice(0, 4) !== heuteIso.slice(0, 4))}`;
}

const textOder = (wert, ersatz) => {
  const text = typeof wert === 'string' ? wert.trim() : '';
  return text === '' ? ersatz : text;
};

/**
 * Alles, was eine Karte zeigt. null bei unbekannter Kennung.
 * wertText null heisst «Noch keine Daten»: dann kein Balken und kein Stand.
 * balken: 0 bis 100 oder null (kein Balken).
 */
export function karteBestimmen(kennung, daten, heuteIso) {
  const karte = NACH_KENNUNG.get(kennung);
  if (!karte) return null;
  const vorhanden = daten !== null && typeof daten === 'object';
  const gelesen = vorhanden ? karte.lesen(daten) : null;
  const grund = { kennung, name: karte.name };
  if (!gelesen) return { ...grund, wertText: null, balken: null, satz: karte.fehlt, stand: null };
  return {
    ...grund,
    wertText: gelesen.text,
    balken: gelesen.balken === 'daten' ? anteilPruefen(daten.anteil) : gelesen.balken,
    satz: gelesen.satz ?? textOder(daten.satz, KEINE_EINORDNUNG),
    stand: karte.mitStand ? standText(daten.datum, heuteIso) : null,
  };
}

/**
 * Die sichtbaren Karten in der Reihenfolge der Auswahl.
 * Unbekannte und doppelte Kennungen werden übersprungen.
 * @param {{ kennung: string, sichtbar: boolean }[]} auswahl
 * @param {Record<string, object> | null | undefined} kartendaten Daten pro Kennung
 */
export function kartenBestimmen(auswahl, kartendaten, heuteIso) {
  const gesehen = new Set();
  const ergebnis = [];
  for (const eintrag of Array.isArray(auswahl) ? auswahl : []) {
    const kennung = eintrag?.kennung;
    if (eintrag?.sichtbar !== true || gesehen.has(kennung) || !NACH_KENNUNG.has(kennung)) continue;
    gesehen.add(kennung);
    const daten = kartendaten && Object.hasOwn(kartendaten, kennung) ? kartendaten[kennung] : null;
    ergebnis.push(karteBestimmen(kennung, daten, heuteIso));
  }
  return ergebnis;
}

// Spec 009, Abschnitt 6: die zwei Karten mit einer Quelle. Schlaf aus «tagesform/<heute>», die
// letzte Woche aus «woche/<Montag>». Gleiche Form wie karteBestimmen, damit die Anzeige gleich bleibt.
export const SCHLAF_BALKEN = 'Schlafwert von Garmin, 0 bis 100.';
export const WOCHE_ZUM_PLAN = 'Trainierte Stunden im Vergleich zum Plan.';
export const WOCHE_OHNE_PLAN_DAMALS = 'Für diese Woche gab es noch keinen Plan.';
export const WOCHE_OHNE_TRAINING = 'Keine Trainings aufgezeichnet.';

const SCHLAF_KARTE = NACH_KENNUNG.get('schlaf');
const WOCHE_KARTE = NACH_KENNUNG.get('letzte-woche');

/** Einordnung des Schlafwerts: ab 80 gut, 60 bis 79 mittel, darunter wenig erholt. */
export function schlafSatz(wert) {
  if (wert >= 80) return 'Gut geschlafen.';
  if (wert >= 60) return 'Mittel geschlafen.';
  return 'Wenig erholt geschlafen.';
}

/**
 * Karte «Schlaf»: Dauer der letzten Nacht, der Balken ist der Schlafwert von Garmin. Der Satz nennt den
 * Wert zum Balken. Ohne Schlafwert kein Balken. Ohne Schlaf von heute: «Noch keine Daten».
 * - tagesform: geprüftes Dokument «tagesform/<heute>» oder null
 */
export function schlafKarteBestimmen(tagesform, heuteIso) {
  const grund = { kennung: 'schlaf', name: SCHLAF_KARTE.name, balkenBedeutung: SCHLAF_BALKEN };
  const schlaf = tagesform?.datum === heuteIso ? tagesform.schlaf : null;
  if (!positiv(schlaf?.min)) return { ...grund, wertText: null, balken: null, satz: SCHLAF_KARTE.fehlt, stand: null };
  const gerundet = Math.round(schlaf.min);
  const wert = anteilPruefen(schlaf.wert);
  return {
    ...grund,
    wertText: `${Math.floor(gerundet / 60)} h ${gerundet % 60} min`,
    balken: wert,
    satz: wert === null ? KEINE_EINORDNUNG : `${schlafSatz(wert)} Schlafwert ${wert} von 100.`,
    stand: standText(tagesform.datum, heuteIso),
  };
}

/**
 * Karte «Letzte Woche»: Stunden aller Trainings. Mit Plan «7,5 von 8,0 h» und Balken, ohne Plan nur
 * «7,5 h» ohne Balken. Bei 0 h sagt der Satz, dass keine Trainings aufgezeichnet sind.
 * - woche: geprüftes Dokument «woche/<Montag>» oder null
 */
export function wocheKarteBestimmen(woche) {
  const grund = { kennung: 'letzte-woche', name: WOCHE_KARTE.name, balkenBedeutung: WOCHE_KARTE.balkenBedeutung, stand: null };
  if (!nichtNegativ(woche?.stunden)) return { ...grund, wertText: null, balken: null, satz: WOCHE_KARTE.fehlt };
  const nichts = zahlText(woche.stunden, 1) === '0,0';
  if (!nichtNegativ(woche.geplantStunden)) {
    return { ...grund, wertText: `${zahlText(woche.stunden, 1)} h`, balken: null, satz: nichts ? WOCHE_OHNE_TRAINING : WOCHE_OHNE_PLAN_DAMALS };
  }
  if (zahlText(woche.geplantStunden, 1) === '0,0') {
    return { ...grund, wertText: `${zahlText(woche.stunden, 1)} h`, balken: null, satz: nichts ? WOCHE_OHNE_TRAINING : WOCHE_OHNE_PLAN };
  }
  return {
    ...grund,
    wertText: `${zahlText(woche.stunden, 1)} von ${zahlText(woche.geplantStunden, 1)} h`,
    balken: balkenAus(woche.stunden, woche.geplantStunden),
    satz: nichts ? WOCHE_OHNE_TRAINING : WOCHE_ZUM_PLAN,
  };
}
