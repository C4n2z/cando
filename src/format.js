// Gemeinsame Formate für Zahlen, Zeiten und Pace. Plan und Karten nutzen
// dieselben Funktionen, damit ein Wert überall gleich aussieht (Leitsatz 11).
// Reine Funktionen, ohne Oberfläche.

/** Geschütztes Leerzeichen: Zahl und Einheit brechen nie auseinander. */
export const NBSP = ' ';
/** Bis-Strich mit Wortverbindern: Eine Spanne wie «4:45–4:50» bleibt zusammen. */
export const BIS = '⁠–⁠';

const zweistellig = (zahl) => String(zahl).padStart(2, '0');

/** Zahl mit «'» als Tausender und Komma, zum Beispiel 1840 → «1'840», 8.25 → «8,3». */
export function zahlText(zahl, nachkomma = 0) {
  const [ganz, rest] = zahl.toFixed(nachkomma).split('.');
  const mitTausendern = ganz.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return rest ? `${mitTausendern},${rest}` : mitTausendern;
}

/** Höchstens eine Nachkommastelle, ohne «,0»: 22.5 → «22,5», 32 → «32». */
export function zahlKurz(zahl) {
  const text = zahlText(zahl, 1);
  return text.endsWith(',0') ? text.slice(0, -2) : text;
}

/**
 * Dauer in Sekunden, auf ganze Sekunden gerundet:
 * unter 60 s «45 s», volle Minuten «2 min», sonst «1:30 min».
 */
export function zeitText(sekunden) {
  const s = Math.round(sekunden);
  if (s < 60) return `${s}${NBSP}s`;
  if (s % 60 === 0) return `${zahlText(s / 60)}${NBSP}min`;
  return `${Math.floor(s / 60)}:${zweistellig(s % 60)}${NBSP}min`;
}

/** Minuten und Sekunden ohne Einheit, auf ganze Sekunden gerundet: 285.4 → «4:45». */
export function minuteSekunde(sekunden) {
  const s = Math.round(sekunden);
  return `${Math.floor(s / 60)}:${zweistellig(s % 60)}`;
}

/** Pace in Sekunden pro km: 285 → «4:45/km». */
export function paceText(sekundenProKm) {
  return `${minuteSekunde(sekundenProKm)}/km`;
}
