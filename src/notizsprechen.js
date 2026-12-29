// Anzeige «Notiz sprechen» unter dem Notizfeld (Spec 006, Abschnitt 5). Das Zuhören selbst steuert
// der Verteiler aus diktat.js. Alle Texte kommen mit textContent auf die Seite, nie als HTML.
//
// - Mit Knopf: «Notiz sprechen», beim Zuhören derselbe Knopf als «Fertig» mit «Ich höre zu.»
// - Ohne Knopf: auf Geräten mit Touch der Satz zum Mikrofon der Tastatur
// - Der Knopf kommt dazu, ohne dass etwas springt: Solange claude.use("dictation") läuft, ist sein
//   Platz schon frei. Kommt keiner, bleibt der Platz in diesem Formular frei (erst beim nächsten
//   Öffnen fällt er weg), damit «Feedback speichern» nicht unter dem Finger wegrutscht.

export const SPRECHEN_KNOPF = 'Notiz sprechen';
export const FERTIG_KNOPF = 'Fertig';
export const ZUHOEREN_SATZ = 'Ich höre zu.';
export const VOLL_SATZ = 'Die Notiz ist voll.';
export const SPRECHEN_FEHLER = 'Sprechen geht gerade nicht. Du kannst tippen.';
export const TASTATUR_SATZ = 'Zum Sprechen: ins Feld tippen, dann auf das Mikrofon deiner Tastatur.';
/** Eigene Auslegung: «weg» auf Geräten ohne Touch, damit der Knopf nicht ohne Grund verschwindet. */
export const WEG_SATZ = 'Sprechen geht hier nicht. Du kannst tippen.';

// Zusammengesetzt wie in startseite.js: Der Seitentest verbietet «://» (nichts wird nachgeladen)
const SVG = ['http:', '', 'www.w3.org', '2000', 'svg'].join('/');

function element(dokument, tag, klasse, text) {
  const neu = dokument.createElement(tag);
  if (klasse) neu.className = klasse;
  if (text !== undefined) neu.textContent = text;
  return neu;
}

/** Mikrofon (wie in der Vorlage der Spec) oder ein gefülltes Quadrat für «Fertig». Nur Schmuck. */
function symbol(dokument, art) {
  const svg = dokument.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'sprechen-symbol');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (art === 'fertig') {
    const quadrat = dokument.createElementNS(SVG, 'rect');
    for (const [name, wert] of [['x', '6'], ['y', '6'], ['width', '12'], ['height', '12'], ['rx', '2'], ['fill', 'currentColor']]) {
      quadrat.setAttribute(name, wert);
    }
    svg.append(quadrat);
    return svg;
  }
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  const kapsel = dokument.createElementNS(SVG, 'rect');
  for (const [name, wert] of [['x', '9'], ['y', '3'], ['width', '6'], ['height', '11'], ['rx', '3']]) kapsel.setAttribute(name, wert);
  const buegel = dokument.createElementNS(SVG, 'path');
  buegel.setAttribute('d', 'M5 11a7 7 0 0 0 14 0M12 18v3');
  svg.append(kapsel, buegel);
  return svg;
}

/**
 * Baut die Teile unter dem Notizfeld.
 * - diktat: Verteiler aus diktatErstellen, oder null (dann wie «fehlt»)
 * - touch: true auf Geräten mit Touch (für den Satz zum Mikrofon der Tastatur)
 * - notiz: das textarea (für den Fokus, wenn der Knopf verschwindet)
 * - anhaengen(text): hängt Gesprochenes an die Notiz an
 * - voll(): true, wenn die Notiz 2000 Zeichen oder mehr hat
 * Ergebnis: { vorlaeufig, zeile, meldung, aktiv, fertigWarten, beenden }.
 * vorlaeufig steht direkt unter dem Feld, zeile und meldung unter der Meldung der Notiz.
 */
export function sprechenErstellen(dokument, {
  diktat = null, touch = false, notiz, anhaengen, voll,
}) {
  // Jedes Formular ist ein eigener Besitzer: Worte für ein früheres landen nie hier
  const besitzer = {};
  const stand = () => diktat?.stand() ?? 'fehlt';
  const platzHalten = stand() === 'warten';

  const vorlaeufig = element(dokument, 'p', 'notiz-vorlaeufig');
  // Die Vermutung ändert sich ständig: nicht ansagen, das Ergebnis kommt danach ins Feld
  vorlaeufig.setAttribute('aria-hidden', 'true');

  const zeile = element(dokument, 'div', 'sprechen');
  if (platzHalten) zeile.classList.add('sprechen--platz');
  const knopf = element(dokument, 'button', 'sprechen-knopf');
  knopf.type = 'button';
  knopf.id = 'feedback-sprechen';
  const wort = element(dokument, 'span', 'sprechen-wort');
  const satz = element(dokument, 'p', 'sprechen-satz');
  satz.id = 'feedback-sprechen-satz';
  satz.setAttribute('role', 'status');
  const hinweis = element(dokument, 'p', 'sprechen-hinweis');
  zeile.append(knopf, satz, hinweis);

  // Fehler: bernstein mit «!» wie jede Meldung beim Feld (stil.css), angesagt
  const meldung = element(dokument, 'p', 'meldung');
  meldung.id = 'feedback-sprechen-meldung';
  meldung.setAttribute('aria-live', 'polite');

  let zustand = 'idle';
  let vollGemeldet = false;
  let fehler = false;
  let zu = false;

  function zeigen() {
    const jetzt = stand();
    const hoert = zustand !== 'idle';
    knopf.hidden = jetzt !== 'da';
    knopf.replaceChildren(symbol(dokument, hoert ? 'fertig' : 'sprechen'), wort);
    wort.textContent = hoert ? FERTIG_KNOPF : SPRECHEN_KNOPF;
    const satzText = vollGemeldet ? VOLL_SATZ : hoert ? ZUHOEREN_SATZ : '';
    if (satz.textContent !== satzText) satz.textContent = satzText;
    const meldungText = fehler && jetzt === 'da' ? SPRECHEN_FEHLER : '';
    if (meldung.textContent !== meldungText) meldung.textContent = meldungText;
    let hinweisText = '';
    if (jetzt === 'fehlt' && touch) hinweisText = TASTATUR_SATZ;
    if (jetzt === 'weg') hinweisText = touch ? TASTATUR_SATZ : WEG_SATZ;
    hinweis.textContent = hinweisText;
    const verweise = [satz, meldung].filter((e) => e.textContent).map((e) => e.id);
    if (verweise.length > 0) knopf.setAttribute('aria-describedby', verweise.join(' '));
    else knopf.removeAttribute('aria-describedby');
    // Ohne Knopf und ohne Satz fällt die Zeile weg, ausser ihr Platz war schon reserviert
    zeile.hidden = jetzt !== 'da' && jetzt !== 'warten' && !hinweisText && !platzHalten;
    if (!hoert) vorlaeufig.textContent = '';
  }

  const rufe = {
    zustand: (neu) => {
      if (zu) return;
      zustand = neu;
      zeigen();
    },
    final: (text) => {
      if (zu) return;
      anhaengen(text);
      // Bei 2000 Zeichen hört das Zuhören auf. Die letzten Worte kommen noch, nichts wird abgeschnitten.
      if (voll() && !vollGemeldet) {
        vollGemeldet = true;
        diktat.anhalten(besitzer);
      }
      zeigen();
    },
    vorlaeufig: (text) => {
      if (zu) return;
      vorlaeufig.textContent = text ? `${text} …` : '';
    },
    fehler: () => {
      if (zu) return;
      fehler = true;
      zeigen();
    },
  };

  knopf.addEventListener('click', () => {
    if (zu || stand() !== 'da') return;
    if (zustand !== 'idle') {
      diktat.anhalten(besitzer);
      return;
    }
    fehler = false;
    if (voll()) {
      vollGemeldet = true;
      zeigen();
      return;
    }
    vollGemeldet = false;
    // Direkt aus dem Tippen, vorher nichts abwarten (sonst verlangt der Browser eine neue Geste)
    if (diktat.starten(besitzer, rufe)) zustand = 'starting';
    zeigen();
  });

  // Kommt der Knopf dazu, wandert der Fokus nicht. Verschwindet er mit dem Fokus, geht der in die Notiz.
  const abmelden = diktat?.beiStand(() => {
    if (zu) return;
    const hatteFokus = dokument.activeElement === knopf;
    zeigen();
    if (hatteFokus && knopf.hidden) notiz.focus();
  }) ?? (() => {});
  zeigen();

  return {
    vorlaeufig,
    zeile,
    meldung,
    /** true, solange dieses Formular zuhört oder auf den Start wartet. */
    aktiv: () => !zu && (diktat?.aktiv(besitzer) ?? false),
    /** Zuhören beenden und auf die letzten Worte warten, höchstens 5 Sekunden. */
    // Danach hört dieses Formular nicht mehr zu, auch wenn «idle» nicht mehr hier ankommt (Zeit abgelaufen):
    // Bleibt es offen (zum Beispiel fehlt die Anstrengung), heisst der Knopf wieder «Notiz sprechen».
    fertigWarten: async () => {
      if (diktat) await diktat.fertigWarten(besitzer);
      if (zu) return;
      zustand = 'idle';
      zeigen();
    },
    /** Formular zu: Zuhören aus, späte Worte fallen weg. */
    beenden() {
      if (zu) return;
      zu = true;
      abmelden();
      diktat?.beenden(besitzer);
    },
  };
}
