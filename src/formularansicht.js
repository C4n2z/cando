// Anzeige des Formulars «Feedback» (Spec 006, Abschnitt 1). Gerechnet wird in formular.js
// und rueckmeldung.js. Alle Werte kommen mit textContent oder value auf die Seite, nie als HTML.
//
// Teil 6-4b1: ohne Gewichtszeilen. Gibt es schon eine Rückmeldung, gehen ihre Übungen genau
// wie gespeichert mit. Sonst sind es keine: Ein Gewicht aus Plan oder Vorschlag wird nie gespeichert.
import { formularQuelleBestimmen, formularStartwerte, notizFehlerText } from './formular.js';
import { rueckmeldungErstellen } from './rueckmeldung.js';

export const FORMULAR_TITEL = 'Wie war es?';
export const ANSTRENGUNG_FEHLER = 'Wähle die Anstrengung von 1 bis 10.';
export const SCHMERZEN_SATZ = 'Mach Pause oder nur Lockeres. Wird es nicht besser, lass es abklären.';
export const NOTIZ_BEISPIEL = 'Zum Beispiel: Schultern noch müde';
const ENDEN = { 1: 'sehr leicht', 10: 'alles gegeben' };

function element(dokument, tag, klasse, text) {
  const neu = dokument.createElement(tag);
  if (klasse) neu.className = klasse;
  if (text !== undefined) neu.textContent = text;
  return neu;
}

function knopf(dokument, klasse, text) {
  const neu = element(dokument, 'button', klasse, text);
  neu.type = 'button';
  return neu;
}

/** Gespeicherte Übung wieder im Speicherformat: anzahl, von und bis nur, wenn bekannt. */
function uebungWieGespeichert({ uebung, name, kg, anzahl, von, bis, ergebnis }) {
  const eintrag = { uebung, name, kg };
  if (anzahl !== null) eintrag.anzahl = anzahl;
  if (von !== null) eintrag.von = von;
  if (bis !== null) eintrag.bis = bis;
  eintrag.ergebnis = ergebnis;
  return eintrag;
}

/**
 * Meldung beim Feld: bernstein mit «!» (stil.css), leer, solange es nichts zu melden gibt.
 * Sie wird angesagt (aria-live), und jedes Element in «felder» ist über aria-describedby mit ihr
 * verbunden, auch die Taste, die den Fokus bekommt. «ungueltig» bekommt aria-invalid.
 */
function meldungErstellen(dokument, id, ungueltig, felder = () => [ungueltig]) {
  const meldung = element(dokument, 'p', 'meldung');
  meldung.id = id;
  meldung.setAttribute('aria-live', 'polite');
  const setzen = (text) => {
    if (meldung.textContent !== (text ?? '')) meldung.textContent = text ?? '';
    if (text) ungueltig.setAttribute('aria-invalid', 'true');
    else ungueltig.removeAttribute('aria-invalid');
    for (const feld of felder()) {
      if (text) feld.setAttribute('aria-describedby', id);
      else feld.removeAttribute('aria-describedby');
    }
  };
  return { meldung, setzen };
}

/**
 * Baut die Karte «Wie war es?» für eine Einheit.
 * - einheit: geprüft aus planPruefen (mit id, datum, art, uebungen, ausweich)
 * - knopf: aus feedbackKnopfBestimmen, mit schluessel und bestehend
 * - gewaehlt: true, wenn gerade das Ausweichtraining gezeigt wird
 * - liste: geordnete Rückmeldungen (für den Vorschlag ab 6-4b2)
 * - jetzt: () => Date, für «gespeichert»
 * - speichern(schluessel, dokument) und abbrechen() rufen die Startseite
 * Ergebnis: { element, fokussieren } — fokussieren setzt den Fokus auf «Wie war es?».
 */
export function formularErstellen(dokument, {
  einheit, knopf: feedbackKnopf, gewaehlt = false, liste = [], jetzt, speichern, abbrechen,
}) {
  const bestehend = feedbackKnopf.bestehend ?? null;
  const { ausweich, quelle } = formularQuelleBestimmen({ einheit, bestehend, gewaehlt });
  const { eingaben } = formularStartwerte({ quelle, bestehend, liste, datum: einheit.datum });
  const titelText = quelle.titel || 'Einheit ohne Titel';

  const karte = element(dokument, 'section', 'formular');
  karte.id = 'feedback-formular';
  karte.setAttribute('aria-label', `Feedback zu ${titelText}`);
  const titel = element(dokument, 'h3', 'formular-titel', FORMULAR_TITEL);
  titel.setAttribute('tabindex', '-1');
  karte.append(titel, element(dokument, 'p', 'formular-einheit', titelText));

  // Anstrengung: 1 bis 10 zum Antippen, gewählt mit Farbe und Haken (stil.css)
  const frage = element(dokument, 'h4', 'formular-frage', 'Anstrengung');
  frage.id = 'feedback-anstrengung';
  const skala = element(dokument, 'div', 'skala');
  skala.setAttribute('role', 'group');
  skala.setAttribute('aria-labelledby', frage.id);
  // Die Tasten entstehen gleich danach, die Meldung fragt sie erst beim Setzen ab
  const anstrengungMeldung = meldungErstellen(dokument, 'feedback-anstrengung-meldung', skala, () => [skala, ...werte]);
  const werte = [];
  for (let wert = 1; wert <= 10; wert += 1) {
    const taste = knopf(dokument, 'skala-wert', String(wert));
    taste.setAttribute('aria-label', ENDEN[wert] ? `${wert} von 10, ${ENDEN[wert]}` : `${wert} von 10`);
    taste.addEventListener('click', () => {
      eingaben.anstrengung = wert;
      anstrengungMeldung.setzen(null);
      anstrengungZeigen();
    });
    werte.push(taste);
    skala.append(taste);
  }
  const anstrengungZeigen = () => werte.forEach((taste, i) => {
    taste.setAttribute('aria-pressed', String(eingaben.anstrengung === i + 1));
  });
  anstrengungZeigen();
  const enden = element(dokument, 'div', 'skala-enden');
  enden.setAttribute('aria-hidden', 'true');
  enden.append(element(dokument, 'span', '', ENDEN[1]), element(dokument, 'span', '', ENDEN[10]));
  // Die Meldung steht unter «sehr leicht» und «alles gegeben» (Wunsch von Can)
  karte.append(frage, skala, enden, anstrengungMeldung.meldung);

  // Schmerzen oder krank: Schalter mit sichtbarem «an»/«aus», Satz wird angesagt
  const schalter = knopf(dokument, 'schalter');
  schalter.setAttribute('role', 'switch');
  const schalterWort = element(dokument, 'span', 'schalter-wort');
  const bahn = element(dokument, 'span', 'schalter-bahn');
  schalterWort.setAttribute('aria-hidden', 'true');
  bahn.setAttribute('aria-hidden', 'true');
  schalter.append(element(dokument, 'span', 'schalter-text', 'Schmerzen oder krank'), schalterWort, bahn);
  const schmerzenSatz = element(dokument, 'p', 'schalter-satz');
  schmerzenSatz.setAttribute('aria-live', 'polite');
  const schmerzenZeigen = () => {
    schalter.setAttribute('aria-checked', String(eingaben.schmerzen));
    schalterWort.textContent = eingaben.schmerzen ? 'an' : 'aus';
    schmerzenSatz.textContent = eingaben.schmerzen ? SCHMERZEN_SATZ : '';
    schmerzenSatz.classList.toggle('schalter-satz--an', eingaben.schmerzen);
  };
  schalter.addEventListener('click', () => {
    eingaben.schmerzen = !eingaben.schmerzen;
    schmerzenZeigen();
  });
  schmerzenZeigen();
  karte.append(schalter, schmerzenSatz);

  // Notiz: normales textarea ohne feste Sperre, wächst mit dem Text
  const beschriftung = element(dokument, 'label', 'formular-frage', 'Notiz (freiwillig)');
  beschriftung.setAttribute('for', 'feedback-notiz');
  const notiz = element(dokument, 'textarea', 'notiz');
  notiz.id = 'feedback-notiz';
  notiz.setAttribute('placeholder', NOTIZ_BEISPIEL);
  notiz.setAttribute('rows', '2');
  notiz.value = eingaben.notiz;
  const notizMeldung = meldungErstellen(dokument, 'feedback-notiz-meldung', notiz);
  const hoeheAnpassen = () => {
    notiz.style.setProperty('height', 'auto');
    if (typeof notiz.scrollHeight === 'number' && notiz.scrollHeight > 0) {
      notiz.style.setProperty('height', `${notiz.scrollHeight + 2}px`);
    }
  };
  notiz.addEventListener('input', () => {
    eingaben.notiz = notiz.value;
    notizMeldung.setzen(notizFehlerText(eingaben.notiz));
    hoeheAnpassen();
  });
  notizMeldung.setzen(notizFehlerText(eingaben.notiz));
  karte.append(beschriftung, notiz, notizMeldung.meldung);

  const sichern = knopf(dokument, 'hauptknopf', 'Feedback speichern');
  const zurueck = knopf(dokument, 'formular-abbrechen', 'Abbrechen');
  sichern.addEventListener('click', () => {
    // Gewichte erst ab 6-4b2: neu wird keine Übung erfasst
    const ergebnis = rueckmeldungErstellen({ einheit, ausweich, eingaben: { ...eingaben, gewichte: {} }, jetzt: jetzt() });
    if (!ergebnis.ok) {
      const fehlt = new Set(ergebnis.fehler.map((f) => f.feld));
      if (fehlt.has('anstrengung')) anstrengungMeldung.setzen(ANSTRENGUNG_FEHLER);
      notizMeldung.setzen(notizFehlerText(eingaben.notiz));
      (fehlt.has('anstrengung') ? werte[0] : notiz).focus();
      return;
    }
    const dokumentNeu = { ...ergebnis.dokument, uebungen: bestehend ? bestehend.uebungen.map(uebungWieGespeichert) : [] };
    speichern(ergebnis.schluessel, dokumentNeu);
  });
  zurueck.addEventListener('click', () => abbrechen());
  karte.append(sichern, zurueck);

  return { element: karte, fokussieren: () => titel.focus(), hoeheAnpassen };
}
