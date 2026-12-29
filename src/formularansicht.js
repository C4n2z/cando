// Anzeige des Formulars «Feedback» (Spec 006, Abschnitt 1). Gerechnet wird in formular.js
// und rueckmeldung.js. Alle Werte kommen mit textContent oder value auf die Seite, nie als HTML.
//
// Gewichte: eine Zeile pro Übung mit «−», Feld, «+» und dem Ergebnis zum Antippen. Gespeichert
// wird eine Übung nur mit gültigem Gewicht und gewähltem Ergebnis: Ein Gewicht aus Plan oder
// Vorschlag allein wird nie gespeichert (Kriterium 4).
import {
  ERGEBNIS_FEHLT, NACHFRAGE_FRAGE, eingabenGeaendert, ergebnisFehlt, formularQuelleBestimmen, formularStartwerte,
  gesprochenAnfuegen,
  gespeichertText, gleicherStand, kgFehlerText, kgSchritt, nachfrageSatz, notizFehlerText, uebungenZumSpeichern,
  vorschlagZeigen,
} from './formular.js';
import { sprechenErstellen } from './notizsprechen.js';
import { NOTIZ_HOECHSTENS, rueckmeldungErstellen } from './rueckmeldung.js';

export const FORMULAR_TITEL = 'Wie war es?';
export const ANSTRENGUNG_FEHLER = 'Wähle die Anstrengung von 1 bis 10.';
export const SCHMERZEN_SATZ = 'Mach Pause oder nur Lockeres. Wird es nicht besser, lass es abklären.';
export const NOTIZ_BEISPIEL = 'Zum Beispiel: Schultern noch müde';
export const GEWICHTE_ERKLAERUNG = 'Tippe an, wie viele Wiederholungen dein schwächster Satz hatte. '
  + 'Was du offen lässt, wird nicht gespeichert.';
const ENDEN = { 1: 'sehr leicht', 10: 'alles gegeben' };
export const SPEICHERN_FEHLER = 'Nicht gespeichert. Prüfe die Verbindung.';
export const SPEICHERN_LAEUFT = 'Wird gespeichert';
export const FRUEHER_GESPEICHERT = 'Der frühere Stand ist gespeichert.';
export const WEITER_AUSFUELLEN = 'Weiter ausfüllen';
export const VERWERFEN = 'Verwerfen';
/** Text des Hauptknopfs je nach Zustand des Speicherns. */
export const SPEICHERN_KNOPF = Object.freeze({
  offen: 'Feedback speichern', speichert: SPEICHERN_LAEUFT, fehler: 'Nochmals speichern', frueher: 'Feedback speichern',
});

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

/** aria-describedby aus allen gerade gültigen ids, ohne Attribut, wenn es keine gibt. */
function verweiseSetzen(feld, ids) {
  const liste = ids.filter(Boolean);
  if (liste.length > 0) feld.setAttribute('aria-describedby', liste.join(' '));
  else feld.removeAttribute('aria-describedby');
}

/**
 * Meldung beim Feld: bernstein mit «!» (stil.css), leer, solange es nichts zu melden gibt.
 * Sie wird angesagt (aria-live). «ungueltig» bekommt aria-invalid, ausser bei setzen(text, false):
 * Dann ist das Feld nicht falsch, es fehlt nur etwas anderes. Nach jedem Setzen ruft sie
 * «danach», damit das Feld seine Verweise (aria-describedby) neu zusammensetzt.
 */
function meldungErstellen(dokument, id, ungueltig, danach = () => {}) {
  const meldung = element(dokument, 'p', 'meldung');
  meldung.id = id;
  meldung.setAttribute('aria-live', 'polite');
  const setzen = (text, markieren = true) => {
    if (meldung.textContent !== (text ?? '')) meldung.textContent = text ?? '';
    if (text && markieren) ungueltig.setAttribute('aria-invalid', 'true');
    else ungueltig.removeAttribute('aria-invalid');
    danach();
  };
  return { meldung, setzen, id: () => (meldung.textContent ? id : null) };
}

/**
 * Eine Zeile «Gewichte»: Name, «−», Feld mit «kg», «+», darunter ruhig «pro Hand» und «Vorschlag»
 * mit Grund oder «Gespeichert: …», die Meldung und die Ergebnisknöpfe.
 * Gibt { element, feld, pruefen } zurück. pruefen(anzeigen) setzt die Meldung der Übung und gibt
 * das Element für den Fokus zurück, oder null ohne Meldung:
 * - Ergebnis gewählt, Gewicht passt nicht: Meldung zum Gewicht, Fokus aufs Feld.
 * - Kein Ergebnis, Gewicht vom vorausgefüllten Wert geändert (ergebnisFehlt): ERGEBNIS_FEHLT,
 *   Fokus auf den ersten Ergebnisknopf. Das Feld gilt dann nicht als falsch (kein aria-invalid).
 * Die beiden schliessen sich aus und stehen an derselben Stelle über den Ergebnisknöpfen.
 * geaendert() kommt nach jeder Eingabe (für den Satz der Nachfrage).
 */
function gewichtZeile(dokument, zeile, eingabe, nummer, geaendert = () => {}) {
  const basis = `feedback-uebung-${nummer}`;
  const block = element(dokument, 'div', 'uebung');
  block.setAttribute('role', 'group');
  block.setAttribute('aria-label', zeile.name);

  const kopf = element(dokument, 'div', 'uebung-kopf');
  const name = element(dokument, 'p', 'uebung-name', zeile.name);
  name.setAttribute('aria-hidden', 'true'); // Die Gruppe trägt den Namen schon
  const gruppe = element(dokument, 'div', 'kg-gruppe');
  const weniger = knopf(dokument, 'kg-knopf', '−');
  weniger.setAttribute('aria-label', `Weniger Gewicht, ${zeile.name}`);
  const feld = element(dokument, 'input', 'kg-feld');
  feld.id = `${basis}-kg`;
  feld.type = 'text';
  feld.setAttribute('inputmode', 'decimal');
  feld.setAttribute('autocomplete', 'off');
  feld.setAttribute('enterkeyhint', 'done');
  feld.setAttribute('aria-label', `Gewicht ${zeile.name} in kg${zeile.proHand ? ' pro Hand' : ''}`);
  feld.value = eingabe.kgText;
  const kg = element(dokument, 'span', 'kg-einheit', 'kg');
  kg.setAttribute('aria-hidden', 'true');
  const mehr = knopf(dokument, 'kg-knopf', '+');
  mehr.setAttribute('aria-label', `Mehr Gewicht, ${zeile.name}`);
  gruppe.append(weniger, feld, kg, mehr);
  kopf.append(name, gruppe);

  // Ruhig unter dem Feld: «pro Hand», «Vorschlag» oder beides; darunter Grund bzw. «Gespeichert: …»
  const ruhig = element(dokument, 'p', 'uebung-ruhig');
  ruhig.id = `${basis}-ruhig`;
  // «Gespeichert: …» und Grund stehen getrennt, damit ein Vorschlag nie verdeckt, was mitgeht
  const alt = element(dokument, 'p', 'uebung-grund');
  alt.id = `${basis}-gespeichert`;
  const grund = element(dokument, 'p', 'uebung-grund');
  grund.id = `${basis}-grund`;
  const meldung = meldungErstellen(dokument, `${basis}-meldung`, feld, () => verweise());

  const wahl = element(dokument, 'div', 'ergebnisse');
  wahl.setAttribute('role', 'group');
  wahl.setAttribute('aria-label', zeile.gruppe);
  if (zeile.ergebnisse.length === 2) wahl.classList.add('ergebnisse--zwei');
  const tasten = zeile.ergebnisse.map(({ wert, text }) => {
    const taste = knopf(dokument, 'ergebnis', text);
    taste.addEventListener('click', () => {
      // Nochmals tippen wählt wieder ab
      eingabe.ergebnis = eingabe.ergebnis === wert ? null : wert;
      zeigen();
      geaendert();
    });
    wahl.append(taste);
    return { wert, taste };
  });

  let meldungAn = false;
  let fehltErgebnis = false;
  function verweise() {
    verweiseSetzen(feld, [meldung.id(), ...[ruhig, alt, grund].map((e) => (e.textContent ? e.id : null))]);
    // Fehlt das Ergebnis, sagt auch jeder Ergebnisknopf die Meldung, auch der mit dem Fokus
    for (const { taste } of tasten) verweiseSetzen(taste, [fehltErgebnis ? meldung.id() : null]);
  }
  function pruefen(anzeigen = meldungAn) {
    meldungAn = anzeigen;
    const kgText = anzeigen && eingabe.ergebnis ? kgFehlerText(eingabe.kgText) : null;
    fehltErgebnis = anzeigen && ergebnisFehlt(zeile, eingabe);
    if (fehltErgebnis) meldung.setzen(ERGEBNIS_FEHLT, false);
    else meldung.setzen(kgText);
    if (fehltErgebnis) return tasten[0].taste;
    return kgText !== null ? feld : null;
  }
  function zeigen() {
    const vorschlag = vorschlagZeigen(zeile, eingabe.kgText);
    const gespeichert = eingabe.ergebnis ? null : gespeichertText(zeile.gespeichert);
    ruhig.textContent = [zeile.proHand ? 'pro Hand' : '', vorschlag ? 'Vorschlag' : ''].filter(Boolean).join(' · ');
    alt.textContent = gespeichert ?? '';
    grund.textContent = vorschlag ? vorschlag.grund : '';
    for (const { wert, taste } of tasten) taste.setAttribute('aria-pressed', String(eingabe.ergebnis === wert));
    // Nach einem Speicherversuch passt sich die Meldung jeder Änderung an
    pruefen();
    verweise();
  }

  const neuerText = (text) => {
    if (text === null) return;
    eingabe.kgText = text;
    feld.value = text;
    zeigen();
    geaendert();
  };
  weniger.addEventListener('click', () => neuerText(kgSchritt(eingabe.kgText, zeile.steigerung, -1)));
  mehr.addEventListener('click', () => neuerText(kgSchritt(eingabe.kgText, zeile.steigerung, 1)));
  feld.addEventListener('input', () => {
    eingabe.kgText = feld.value;
    zeigen();
    geaendert();
  });
  zeigen();

  block.append(kopf, ruhig, alt, grund, meldung.meldung, wahl);
  return { element: block, feld, pruefen };
}

/**
 * Baut die Karte «Wie war es?» für eine Einheit.
 * - einheit: geprüft aus planPruefen (mit id, datum, art, uebungen, ausweich)
 * - knopf: aus feedbackKnopfBestimmen, mit schluessel und bestehend
 * - gewaehlt: true, wenn gerade das Ausweichtraining gezeigt wird
 * - liste: geordnete Rückmeldungen, für den Vorschlag
 * - jetzt: () => Date, für «gespeichert»
 * - speichern(schluessel, dokument), abbrechen() und verwerfen() rufen die Startseite.
 *   verwerfen() kommt nach «Verwerfen» in der Nachfrage.
 * - fenster: für prefers-reduced-motion beim Scrollen (sonst ohne Animation)
 * - diktat: Verteiler aus diktat.js für «Notiz sprechen», oder null; touch: Gerät mit Touch
 * Ergebnis: { element, fokussieren, hoeheAnpassen, zustandSetzen, gleicheEingaben, nachfrageNoetig,
 * fragen, frageOffen, beenden }. beenden() kommt, wenn das Formular zugeht: Es beendet das Zuhören,
 * und nichts von einem angefangenen Speichern läuft danach weiter.
 * fokussieren setzt den Fokus auf «Wie war es?». zustandSetzen zeigt den Stand des Speicherns
 * (null, 'speichert', 'fehler', 'frueher'); bei 'frueher' mit dem gespeicherten Dokument.
 * gleicheEingaben(dokument) sagt, ob ein gespeichertes Dokument genau den Eingaben entspricht:
 * Dann darf das Formular zuklappen. nachfrageNoetig() sagt, ob beim Schliessen Eingaben verloren
 * gingen; fragen({ block }) zeigt dann «Eingaben verwerfen?» (Spec 006, Abschnitt 4).
 */
export function formularErstellen(dokument, {
  einheit, knopf: feedbackKnopf, gewaehlt = false, liste = [], jetzt, speichern, abbrechen, verwerfen = () => {},
  fenster = null, diktat = null, touch = false,
}) {
  const bestehend = feedbackKnopf.bestehend ?? null;
  const { ausweich, quelle } = formularQuelleBestimmen({ einheit, bestehend, gewaehlt });
  const { eingaben, zeilen } = formularStartwerte({ quelle, bestehend, liste, datum: einheit.datum });
  // Kopie der Startwerte, um Änderungen zu erkennen (Nachfrage «Eingaben verwerfen?»)
  const start = {
    ...eingaben,
    gewichte: Object.fromEntries(Object.entries(eingaben.gewichte).map(([uebung, wert]) => [uebung, { ...wert }])),
  };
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
  const werte = [];
  // Die Meldung hängt an der Gruppe und an jeder Taste, auch an der, die den Fokus bekommt
  const anstrengungMeldung = meldungErstellen(dokument, 'feedback-anstrengung-meldung', skala, () => {
    for (const feld of [skala, ...werte]) verweiseSetzen(feld, [anstrengungMeldung.id()]);
  });
  for (let wert = 1; wert <= 10; wert += 1) {
    const taste = knopf(dokument, 'skala-wert', String(wert));
    taste.setAttribute('aria-label', ENDEN[wert] ? `${wert} von 10, ${ENDEN[wert]}` : `${wert} von 10`);
    taste.addEventListener('click', () => {
      eingaben.anstrengung = wert;
      anstrengungMeldung.setzen(null);
      anstrengungZeigen();
      eingabeGeaendert();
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

  // Gewichte: nur, wenn die Einheit Übungen hat
  const gewichtZeilen = zeilen.map((zeile, i) => gewichtZeile(dokument, zeile, eingaben.gewichte[zeile.uebung], i + 1, () => eingabeGeaendert()));
  if (gewichtZeilen.length > 0) {
    karte.append(
      element(dokument, 'h4', 'formular-frage', 'Gewichte'),
      element(dokument, 'p', 'gewichte-erklaerung', GEWICHTE_ERKLAERUNG),
      ...gewichtZeilen.map((z) => z.element),
    );
  }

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
    eingabeGeaendert();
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
  const notizMeldung = meldungErstellen(dokument, 'feedback-notiz-meldung', notiz, () => {
    verweiseSetzen(notiz, [notizMeldung.id()]);
  });
  const hoeheAnpassen = () => {
    notiz.style.setProperty('height', 'auto');
    if (typeof notiz.scrollHeight === 'number' && notiz.scrollHeight > 0) {
      notiz.style.setProperty('height', `${notiz.scrollHeight + 2}px`);
    }
  };
  // Hat Can seit dem letzten gesprochenen Stück getippt? Am Anfang ja: Das erste Stück gilt wie nach Getipptem.
  let getipptSeither = true;
  notiz.addEventListener('input', () => {
    getipptSeither = true;
    eingaben.notiz = notiz.value;
    notizMeldung.setzen(notizFehlerText(eingaben.notiz));
    hoeheAnpassen();
    eingabeGeaendert();
  });
  notizMeldung.setzen(notizFehlerText(eingaben.notiz));

  /**
   * Gesprochenes ans Ende der Notiz, Getipptes bleibt. Die Leerzeichen regelt gesprochenAnfuegen
   * (formular.js). Tippt Can gerade im Feld, bleibt der Cursor stehen. Gesprochenes zählt wie
   * Getipptes als geänderte Eingabe.
   */
  function notizAnhaengen(text) {
    const alt = notiz.value;
    const teil = gesprochenAnfuegen(alt, text, getipptSeither);
    if (teil === '') return;
    getipptSeither = false;
    const imFeld = dokument.activeElement === notiz && typeof notiz.selectionStart === 'number';
    const auswahl = imFeld ? [notiz.selectionStart, notiz.selectionEnd] : null;
    notiz.value = alt + teil;
    if (auswahl) notiz.setSelectionRange?.(auswahl[0], auswahl[1]);
    eingaben.notiz = notiz.value;
    notizMeldung.setzen(notizFehlerText(eingaben.notiz));
    hoeheAnpassen();
    eingabeGeaendert();
  }
  const sprechen = sprechenErstellen(dokument, {
    diktat,
    touch,
    notiz,
    anhaengen: notizAnhaengen,
    voll: () => [...notiz.value].length >= NOTIZ_HOECHSTENS,
  });
  karte.append(beschriftung, notiz, sprechen.vorlaeufig, notizMeldung.meldung, sprechen.zeile, sprechen.meldung);

  // Speichern (Spec 006, Abschnitt 4): Warnung und Statuszeile direkt über dem Hauptknopf.
  // Die Warnung ist bernstein mit «!» (stil.css), die Statuszeile ruhig. «Wird gespeichert» steht
  // sichtbar auf dem Knopf und in der Statuszeile nur für Vorlesegeräte.
  const warnung = element(dokument, 'p', 'warnung speicher-warnung');
  warnung.id = 'feedback-speichern-warnung';
  warnung.setAttribute('role', 'status');
  warnung.hidden = true;
  const status = element(dokument, 'p', 'speicher-status');
  status.id = 'feedback-speichern-status';
  status.setAttribute('role', 'status');
  const sichern = knopf(dokument, 'hauptknopf', SPEICHERN_KNOPF.offen);
  const zurueck = knopf(dokument, 'formular-abbrechen', 'Abbrechen');

  // Nachfrage «Eingaben verwerfen?» an der Stelle von «Feedback speichern» und «Abbrechen».
  // Eine benannte Gruppe, kein Dialog: Die Seite bleibt bedienbar.
  const nachfrage = element(dokument, 'div', 'nachfrage');
  nachfrage.id = 'feedback-nachfrage';
  nachfrage.setAttribute('role', 'group');
  nachfrage.setAttribute('tabindex', '-1');
  nachfrage.hidden = true;
  const nachfrageFrage = element(dokument, 'p', 'nachfrage-frage', NACHFRAGE_FRAGE);
  nachfrageFrage.id = 'feedback-nachfrage-frage';
  const nachfrageSatzElement = element(dokument, 'p', 'nachfrage-satz');
  nachfrageSatzElement.id = 'feedback-nachfrage-satz';
  nachfrageSatzElement.setAttribute('aria-live', 'polite');
  nachfrage.setAttribute('aria-labelledby', nachfrageFrage.id);
  nachfrage.setAttribute('aria-describedby', nachfrageSatzElement.id);
  const weiter = knopf(dokument, 'hauptknopf', WEITER_AUSFUELLEN);
  const wegwerfen = knopf(dokument, 'formular-abbrechen', VERWERFEN);
  nachfrage.append(nachfrageFrage, nachfrageSatzElement, weiter, wegwerfen);

  let jetzigerZustand = null;
  // Speichern wartet auf die letzten gesprochenen Worte; «zu»: das Formular ist geschlossen
  let wartetAufWorte = false;
  let zu = false;
  let frageOffen = false;
  // Zuletzt gesendetes Dokument und das ältere, das schon gespeichert ist («frueher»)
  let gesendet = null;
  let frueherDokument = null;

  function satzZeigen() {
    const text = nachfrageSatz({
      speichert: jetzigerZustand === 'speichert',
      geaendertSeitSenden: gesendet === null || !gleicheEingaben(gesendet),
      frueherGespeichert: frueherDokument !== null,
    });
    if (nachfrageSatzElement.textContent !== text) nachfrageSatzElement.textContent = text;
  }

  // Das Formular bleibt während der Frage bedienbar: Jede Eingabe bringt den Satz auf den Stand
  // (zum Beispiel von «wird gerade gespeichert» zu «letzte Änderungen nicht gespeichert»).
  function eingabeGeaendert() {
    if (frageOffen) satzZeigen();
  }

  /**
   * true, wenn beim Schliessen etwas verloren ginge: Speichern läuft, oder die Eingaben weichen
   * vom schon gespeicherten Stand ab, sonst von den Werten beim Öffnen.
   */
  function nachfrageNoetig() {
    if (jetzigerZustand === 'speichert') return true;
    if (frueherDokument !== null) return !gleicheEingaben(frueherDokument);
    return eingabenGeaendert({ start, eingaben, zeilen });
  }

  /**
   * Frage zeigen, Fokus auf die Gruppe, die Seite scrollt hin («block» für scrollIntoView,
   * zum Beispiel 'nearest' beim Abbrechen). Bei reduzierter Bewegung ohne Animation.
   */
  function fragen({ block = 'center' } = {}) {
    frageOffen = true;
    nachfrage.hidden = false;
    zustandSetzen(jetzigerZustand);
    nachfrage.focus({ preventScroll: true });
    const ruhig = fenster?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches !== false;
    nachfrage.scrollIntoView({ block, behavior: ruhig ? 'auto' : 'smooth' });
  }

  weiter.addEventListener('click', () => {
    frageOffen = false;
    nachfrage.hidden = true;
    zustandSetzen(jetzigerZustand);
    sichern.focus({ preventScroll: true });
  });
  wegwerfen.addEventListener('click', () => verwerfen());

  /**
   * Zustand des Speicherns zeigen: null (nichts), 'speichert', 'fehler' oder 'frueher'
   * («Der frühere Stand ist gespeichert.»). Eingaben bleiben immer, wie sie sind.
   */
  function zustandSetzen(zustand, gespeichertesDokument = null) {
    jetzigerZustand = zustand;
    if (zustand === 'frueher' && gespeichertesDokument !== null) frueherDokument = gespeichertesDokument;
    warnung.hidden = zustand !== 'fehler' || frageOffen;
    warnung.textContent = zustand === 'fehler' ? SPEICHERN_FEHLER : '';
    status.textContent = zustand === 'speichert' ? SPEICHERN_LAEUFT : zustand === 'frueher' ? FRUEHER_GESPEICHERT : '';
    status.classList.toggle('nur-vorlesen', zustand === 'speichert');
    sichern.textContent = wartetAufWorte ? SPEICHERN_LAEUFT : SPEICHERN_KNOPF[zustand] ?? SPEICHERN_KNOPF.offen;
    verweiseSetzen(sichern, [warnung.hidden ? null : warnung.id, status.textContent ? status.id : null]);
    // Solange die Frage steht, zeigt sie den Stand; Warnung und Statuszeile kommen danach wieder
    status.hidden = frageOffen;
    sichern.hidden = frageOffen;
    zurueck.hidden = frageOffen;
    if (frageOffen) satzZeigen();
  }

  /** Das Dokument, das «Feedback speichern» jetzt schicken würde, oder null, wenn es so nicht geht. */
  function dokumentBauen(ergebnis) {
    if (!ergebnis.ok) return null;
    const uebungen = uebungenZumSpeichern({
      zeilen, gewichte: eingaben.gewichte, erstellt: ergebnis.dokument.uebungen, bestehend,
    });
    return { schluessel: ergebnis.schluessel, dokument: { ...ergebnis.dokument, uebungen } };
  }

  /**
   * true, wenn «gespeichert» genau den Stand der Eingaben hat (ohne den Zeitpunkt).
   * Eine Übung mit geändertem Gewicht ohne Ergebnis (ergebnisFehlt) käme gar nicht ins Dokument.
   * Sie ist trotzdem eine Eingabe, die nicht gespeichert ist: Dann sind die Eingaben nie gleich.
   */
  function gleicheEingaben(gespeichertesDokument) {
    if (zeilen.some((zeile) => ergebnisFehlt(zeile, eingaben.gewichte[zeile.uebung]))) return false;
    const jetztDa = dokumentBauen(rueckmeldungErstellen({ einheit, ausweich, eingaben, jetzt: jetzt() }));
    return jetztDa !== null && gleicherStand(jetztDa.dokument, gespeichertesDokument);
  }

  // Speichern während des Zuhörens: erst, wenn die letzten Worte da sind (höchstens 5 Sekunden).
  // In der Zeit steht «Wird gespeichert», nochmals Tippen zählt nicht. Geht das Formular in der
  // Zeit zu, wird nichts gespeichert.
  sichern.addEventListener('click', () => {
    if (wartetAufWorte) return;
    if (!sprechen.aktiv()) {
      speichernJetzt();
      return;
    }
    wartetAufWorte = true;
    zustandSetzen(jetzigerZustand);
    sprechen.fertigWarten().then(() => {
      wartetAufWorte = false;
      if (zu) return;
      zustandSetzen(jetzigerZustand);
      speichernJetzt();
    });
  });

  function speichernJetzt() {
    // Was im Feld steht, gilt, auch wenn die Diktierfunktion der Tastatur kein «input» gemeldet hat
    eingaben.notiz = notiz.value;
    const ergebnis = rueckmeldungErstellen({ einheit, ausweich, eingaben, jetzt: jetzt() });
    // Alle Meldungen setzen, der Fokus geht auf das erste Feld mit Fehler, in der Reihenfolge des Formulars.
    // Eine Übung mit geändertem Gewicht ohne Ergebnis hält das Speichern auf, auch wenn sonst alles passt.
    const gewichtFehler = gewichtZeilen.map((z) => z.pruefen(true)).filter(Boolean);
    if (!ergebnis.ok || gewichtFehler.length > 0) {
      const fehlt = new Set(ergebnis.ok ? [] : ergebnis.fehler.map((f) => f.feld));
      if (fehlt.has('anstrengung')) anstrengungMeldung.setzen(ANSTRENGUNG_FEHLER);
      notizMeldung.setzen(notizFehlerText(eingaben.notiz));
      if (fehlt.has('anstrengung')) werte[0].focus();
      else if (gewichtFehler.length > 0) gewichtFehler[0].focus();
      else notiz.focus();
      return;
    }
    const fertig = dokumentBauen(ergebnis);
    gesendet = fertig.dokument;
    speichern(fertig.schluessel, fertig.dokument);
  }
  zurueck.addEventListener('click', () => abbrechen());
  karte.append(warnung, status, sichern, zurueck, nachfrage);

  return {
    element: karte,
    fokussieren: () => titel.focus(),
    hoeheAnpassen,
    zustandSetzen,
    gleicheEingaben,
    nachfrageNoetig,
    fragen,
    frageOffen: () => frageOffen,
    beenden() {
      zu = true;
      sprechen.beenden();
    },
  };
}
