// Regeln für «Meine Karten». Reine Funktionen, ohne Oberfläche.
// Gerechnet wird hier nur das Format und, bei «x von y», der Balken.
// Rennzeit, Tagesform und Einordnung rechnet erst Spec 003.
// Fehlt etwas, steht das ehrlich da: nie eine 0, nie ein ausgedachter Wert.
import { datumMitMonat, istDatum, tageVerschieben } from './datum.js';

export const KEINE_DATEN = 'Noch keine Daten';
export const KEINE_EINORDNUNG = 'Noch keine Einordnung.';
export const WOCHE_OHNE_PLAN = 'Keine Einheiten geplant.';

// Hilfen für Zahlen
const istZahl = (x) => typeof x === 'number' && Number.isFinite(x);
// Grösser als 0 erst nach dem Runden auf ganze Einheiten (min, s, kcal): 0.3 min ist nie «0 h 0 min».
const positiv = (x) => istZahl(x) && Math.round(x) > 0;
const nichtNegativ = (x) => istZahl(x) && x >= 0;
const zweistellig = (zahl) => String(zahl).padStart(2, '0');

/** Zahl mit «'» als Tausender und Komma, zum Beispiel 1840 → «1'840», 8.25 → «8,3». */
export function zahlText(zahl, nachkomma = 0) {
  const [ganz, rest] = zahl.toFixed(nachkomma).split('.');
  const mitTausendern = ganz.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return rest ? `${mitTausendern},${rest}` : mitTausendern;
}

/** Minuten als Stunden und Minuten, zum Beispiel 72 → «1:12». */
function stundeMinute(minuten) {
  const gerundet = Math.round(minuten);
  return `${Math.floor(gerundet / 60)}:${zweistellig(gerundet % 60)}`;
}

/** Sekunden als Minuten und Sekunden, zum Beispiel 312 → «5:12». */
function minuteSekunde(sekunden) {
  const gerundet = Math.round(sekunden);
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
      ? { text: `${minuteSekunde(sekundenProKm)} min/km`, balken: 'daten' } : null),
  },
  {
    kennung: 'laufen-stationen',
    name: 'Laufen nach Stationen',
    herkunft: 'gemessen', // Schnitt der Läufe direkt nach einer Station, letzte Einheit
    mitStand: true,
    balkenBedeutung: 'Wie nah das Tempo nach Stationen am Zieltempo ist.',
    fehlt: 'Laufen nach Stationen fehlt. Zeichne eine Einheit mit Stationen mit der Uhr auf.',
    lesen: ({ sekundenProKm }) => (positiv(sekundenProKm)
      ? { text: `${minuteSekunde(sekundenProKm)} min/km`, balken: 'daten' } : null),
  },
  {
    kennung: 'lunges',
    name: 'Lunges',
    herkunft: 'gemessen', // Zeit für die Station, letzte Einheit
    mitStand: true,
    balkenBedeutung: 'Wie nah die Zeit an der Zielzeit ist.',
    fehlt: 'Lunges fehlen. Zeichne eine Einheit mit Stationen mit der Uhr auf.',
    lesen: ({ sekunden }) => (positiv(sekunden)
      ? { text: `${minuteSekunde(sekunden)} min`, balken: 'daten' } : null),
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
