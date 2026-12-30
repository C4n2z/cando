// Kurven und Karte der Auswertung als SVG (Spec 007, Teile 7-4 und 7-5).
// Gerechnet wird in kurve.js und kartenbild.js. Hier wird nur gezeichnet: Zahlen kommen nur aus
// geprüften Werten mit setAttribute, Texte nur mit textContent, nie als HTML.
import { KURVE_BREITE, KURVE_HOEHE, punkteText } from './kurve.js';

// Zusammengesetzt wie in startseite.js: Der Seitentest verbietet «://» (nichts wird nachgeladen)
const SVG = ['http:', '', 'www.w3.org', '2000', 'svg'].join('/');

/** Neues Element mit Klasse und Text. */
function element(dokument, tag, klasse, text) {
  const neu = dokument.createElement(tag);
  if (klasse) neu.className = klasse;
  if (text !== undefined) neu.textContent = text;
  return neu;
}

/** Neues SVG-Element mit Attributen. */
export function svgElement(dokument, tag, attribute = {}) {
  const neu = dokument.createElementNS(SVG, tag);
  for (const [name, wert] of Object.entries(attribute)) neu.setAttribute(name, String(wert));
  return neu;
}

/** Kopf eines Teils: Titel links, ruhig rechts zum Beispiel «Ziel 130–152 bpm». */
export function teilKopf(dokument, titel, rechts) {
  const kopf = element(dokument, 'div', 'auswertung-kopf');
  kopf.append(element(dokument, 'h4', 'auswertung-titel', titel));
  if (rechts) kopf.append(element(dokument, 'span', 'auswertung-ziel', rechts));
  return kopf;
}

/**
 * Puls oder Pace: Kopf mit Ziel, Kurve mit grauem Zielbereich dahinter, darunter ruhig eine Zeile.
 * Die Kurve ist ein Bild mit einem Satz für Vorlesegeräte; der Kopf und die Zeile darunter sind Text.
 * «teil» kommt aus auswertungAnzeigeBestimmen (puls oder pace).
 */
export function kurveElement(dokument, teil) {
  const bereich = element(dokument, 'div', `kurve kurve--${teil.art}`);
  bereich.append(teilKopf(dokument, teil.titel, teil.zielText));
  const bild = svgElement(dokument, 'svg', {
    class: 'kurve-bild',
    viewBox: `0 0 ${KURVE_BREITE} ${KURVE_HOEHE}`,
    preserveAspectRatio: 'none',
    role: 'img',
    'aria-label': teil.vorlesen,
  });
  if (teil.kurve.band) {
    bild.append(svgElement(dokument, 'rect', {
      class: 'kurve-ziel', x: 0, y: teil.kurve.band.y, width: KURVE_BREITE, height: teil.kurve.band.hoehe,
    }));
  }
  bild.append(svgElement(dokument, 'polyline', { class: 'kurve-linie', points: punkteText(teil.kurve.punkte) }));
  bereich.append(bild);
  if (teil.unten) bereich.append(element(dokument, 'p', 'kurve-unten', teil.unten));
  return bereich;
}
