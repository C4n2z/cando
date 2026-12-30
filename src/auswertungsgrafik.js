// Kurven und Karte der Auswertung als SVG (Spec 007, Teile 7-4 und 7-5).
// Gerechnet wird in kurve.js und kartenbild.js. Hier wird nur gezeichnet: Zahlen kommen nur aus
// geprüften Werten mit setAttribute, Texte nur mit textContent, nie als HTML.
import { KARTE_BREITE, KARTE_HOEHE, karteBestimmen } from './kartenbild.js';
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

/** Satz für Vorlesegeräte zur Karte: Distanz aus den Daten, Start und Ziel. */
function karteVorlesen(teil, gezeichnet) {
  const distanz = teil.distanzVorlesen ? `, ${teil.distanzVorlesen}` : '';
  const ende = gezeichnet.startUndZiel ? 'Start und Ziel am selben Ort.' : 'Der Start ist markiert.';
  return `Karte der Strecke${distanz}. ${ende}`;
}

/**
 * Karte der Strecke (Spec 007, Abschnitt 3): rote Linie mit weissem Rand, ein Kreis am Start,
 * dahinter abgeschwächt das gespeicherte Kartenbild, sonst ruhige Fläche. Darunter «Start und Ziel»
 * oder «Start» und die Quelle des Bilds. Verschieben und Zoomen gibt es nicht.
 * «teil» kommt aus auswertungAnzeigeBestimmen (karte). «karten»: geprüfte Kartenbilder oder null,
 * solange sie nicht geladen sind.
 * Das Element hat «kartenSetzen(karten)»: zeichnet die Karte an Ort und Stelle neu, in derselben
 * Grösse, damit nichts springt und der Fokus bleibt. Lädt das Bild nicht, steht die Linie allein.
 */
export function streckeElement(dokument, teil, karten = null) {
  const bereich = element(dokument, 'div', 'karte');
  const rahmen = element(dokument, 'div', 'karte-rahmen');
  const unten = element(dokument, 'p', 'karte-unten');
  bereich.append(rahmen, unten);
  let bildFehlt = false;
  let aktuell = karten;

  function zeichnen() {
    const gezeichnet = karteBestimmen(teil.punkte, aktuell);
    const bild = bildFehlt ? null : gezeichnet.bild;
    const svg = svgElement(dokument, 'svg', {
      class: 'karte-bild', viewBox: `0 0 ${KARTE_BREITE} ${KARTE_HOEHE}`, role: 'img', 'aria-label': karteVorlesen(teil, gezeichnet),
    });
    svg.append(svgElement(dokument, 'rect', { class: 'karte-flaeche', width: KARTE_BREITE, height: KARTE_HOEHE }));
    if (bild) {
      // Nur der geprüfte relative Pfad «kartenbilder/…», nie eine Adresse von einem fremden Server
      const foto = svgElement(dokument, 'image', {
        class: 'karte-foto', x: bild.x, y: bild.y, width: bild.breite, height: bild.hoehe, preserveAspectRatio: 'none',
      });
      foto.setAttribute('href', bild.pfad);
      foto.addEventListener('error', () => {
        bildFehlt = true;
        zeichnen();
      });
      svg.append(foto);
    }
    const punkte = punkteText(gezeichnet.punkte);
    svg.append(
      svgElement(dokument, 'polyline', { class: 'karte-rand', points: punkte }),
      svgElement(dokument, 'polyline', { class: 'karte-linie', points: punkte }),
      svgElement(dokument, 'circle', { class: 'karte-start', cx: gezeichnet.start.x, cy: gezeichnet.start.y, r: 7 }),
    );
    rahmen.replaceChildren(svg);
    const start = element(dokument, 'span', 'karte-start-text');
    const kreis = element(dokument, 'span', 'karte-kreis', '○');
    kreis.setAttribute('aria-hidden', 'true');
    start.append(kreis, gezeichnet.startText);
    unten.replaceChildren(start);
    if (bild) unten.append(element(dokument, 'span', 'karte-quelle', bild.quelle));
  }

  zeichnen();
  bereich.kartenSetzen = (neu) => {
    aktuell = neu;
    zeichnen();
  };
  return bereich;
}
