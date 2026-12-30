// Anzeige der Startseite. Alle Werte kommen mit textContent auf die Seite,
// nie als HTML. Gerechnet wird in datum.js, kopf.js, zeile.js und training.js.
import {
  AUSWERTUNG_ANSEHEN, AUSWERTUNG_LADEFEHLER, AUSWERTUNG_SCHLIESSEN, COACH_TITEL, ZONEN_TITEL,
  auswertungAnzeigeBestimmen, auswertungFuerEinheit, auswertungLadefehlerZeigen,
} from './auswertung.js';
import { kurveElement, streckeElement } from './auswertungsgrafik.js';
import { BELASTUNG_SATZ } from './belastung.js';
import { doppelteIds, erledigtBestimmen, feedbackKnopfBestimmen } from './formular.js';
import { formularErstellen } from './formularansicht.js';
import { coachWartetElement, holenStatusBauen } from './holenanzeige.js';
import { rueckmeldungenOrdnen } from './vorschlag.js';
import {
  GEWICHTE_LADEFEHLER, VORSCHLAG_WORT, anzeigenMitVorschlag, schmerzHinweisBestimmen, uebungOhneGewicht,
} from './vorschlaganzeige.js';
import { datumLang, wocheBerechnen } from './datum.js';
import { KEINE_DATEN, kartenBestimmen, standardAuswahl } from './karten.js';
import { kartenPruefen } from './kartenbild.js';
import { FIGUR_RAHMEN, figurenBestimmen } from './koerperbild.js';
import { kopfBestimmen } from './kopf.js';
import { gewichtBreiteBestimmen, gewichtHinweisBestimmen } from './zeile.js';
import { istObjekt } from './schritt.js';
import {
  FEHLER_SATZ, FEHLER_TITEL, FEHLT_SATZ, IM_CHAT_FRAGEN, LADEN_TITEL, NOCHMALS_KNOPF,
  OHNE_PLAN_KURZ, OHNE_PLAN_TITEL, UNLESBAR_SATZ, UNLESBAR_TITEL, ZU_NEU_SATZ, ZU_NEU_TITEL, ZU_NEU_TUN,
  einheitSchluessel, tagWort, tageszeileBestimmen, trainingBestimmen, trainingsDesTags, wochenplanBestimmen,
} from './training.js';

/** Neues Element mit Klasse und Text. */
function element(dokument, tag, klasse, text) {
  const neu = dokument.createElement(tag);
  if (klasse) neu.className = klasse;
  if (text !== undefined) neu.textContent = text;
  return neu;
}

/**
 * Kopfbereich: Datum, Ring und Empfehlung. Wird beim Wechsel des gewählten Tags nicht angefasst.
 * «kopf» kommt aus kopfBestimmen oder kopfOhneLiveDaten (kopf.js).
 */
function kopfFuellen(dokument, kopf, heuteIso) {
  dokument.getElementById('datum').textContent = datumLang(heuteIso);

  const ring = dokument.getElementById('ring');
  ring.setAttribute('aria-label', kopf.ringLabel);
  ring.classList.toggle('ring--leer', kopf.wert === null);
  // Der Bogen ist 100 lang: ein Abstand von 100 minus Wert zeigt genau den Wert.
  const bogen = dokument.getElementById('ring-bogen');
  bogen.setAttribute('stroke-dashoffset', String(kopf.wert === null ? 100 : 100 - kopf.wert));
  dokument.getElementById('ring-zahl').textContent = kopf.ringText;

  const einleitung = dokument.getElementById('empfehlung-einleitung');
  einleitung.textContent = kopf.einleitung;
  einleitung.hidden = kopf.einleitung === '';
  dokument.getElementById('empfehlung-titel').textContent = kopf.titel;
  dokument.getElementById('empfehlung-satz').textContent = kopf.satz;
}

/**
 * Knopf für einen Tag der Woche. Sichtbar sind Kürzel und Kurzwort,
 * Vorlesegeräte hören einen ganzen Satz, zum Beispiel «Donnerstag, heute, Locker».
 * «offen»: Es ist noch unklar, ob es einen Plan gibt (laden, Ladefehler). Dann steht
 * kein Kurzwort da, und Vorlesegeräte hören diesen Text statt «kein Plan».
 */
function tagKnopf(dokument, tag, wort, offen = '') {
  const knopf = element(dokument, 'button', 'tag');
  knopf.type = 'button';
  knopf.setAttribute('data-datum', tag.iso);
  if (tag.istHeute) knopf.setAttribute('aria-current', 'date');

  const vorlesen = `${tag.name}${tag.istHeute ? ', heute' : ''}, ${offen || (wort ?? 'kein Plan')}`;
  const kuerzel = element(dokument, 'span', 'tag-kuerzel', tag.kuerzel);
  // Geschütztes Leerzeichen, damit der Knopf gleich hoch bleibt
  const wortTeil = element(dokument, 'span', 'tag-wort', offen ? ' ' : (wort ?? '–'));
  kuerzel.setAttribute('aria-hidden', 'true');
  wortTeil.setAttribute('aria-hidden', 'true');
  knopf.append(kuerzel, wortTeil, element(dokument, 'span', 'nur-vorlesen', vorlesen));
  if (tag.istHeute) {
    const punkt = element(dokument, 'span', 'tag-punkt');
    punkt.setAttribute('aria-hidden', 'true');
    knopf.append(punkt);
  }
  return knopf;
}

/** Etikett für den Zustand: Farbe und Symbol kommen aus stil.css, das Wort steht hier. */
function etikett(dokument, einheit) {
  return element(dokument, 'span', `etikett etikett--${einheit.zustand}`, einheit.zustandWort);
}

/** Ruhiger Hinweis mit «i», zum Beispiel zum Startgewicht. Kein Knopf, nichts zum Antippen. */
const infoSatz = (dokument, text) => element(dokument, 'p', 'info', text);

/**
 * Warnung als kleiner Kasten in Bernstein mit «!» (stil.css) und Satz, zum Beispiel der Hinweis nach
 * Schmerzen (Spec 006, Abschnitt 3). Vorlesegeräte hören «Hinweis:» davor. Keine Ansage: Sie ist Teil
 * der Seite, kein Ereignis.
 */
function warnSatz(dokument, klasse, text) {
  const satz = element(dokument, 'p', `warnung warn-satz ${klasse}`);
  satz.append(element(dokument, 'span', 'nur-vorlesen', 'Hinweis: '), text);
  return satz;
}

/**
 * Zurückhaltender Knopf «Kurs fällt aus?» oder «Zurück zum Kurs».
 * Vorlesegeräte hören dazu, was passiert, bei mehreren Einheiten auch den Titel.
 */
function ausweichKnopf(dokument, einheit, mitTitel) {
  const knopf = element(dokument, 'button', 'ausweich-knopf');
  knopf.type = 'button';
  knopf.setAttribute('data-schluessel', einheit.schluessel);
  knopf.setAttribute('data-fokus', `ausweich:${einheit.schluessel}`);
  const was = einheit.stattTitel ? 'Kurstraining zeigen' : 'Ersatztraining zeigen';
  const satzende = einheit.ausweichKnopf.endsWith('?') ? '' : '.';
  knopf.append(einheit.ausweichKnopf);
  knopf.append(element(dokument, 'span', 'nur-vorlesen', `${satzende} ${mitTitel ? `${mitTitel}: ` : ''}${was}`));
  return knopf;
}

/**
 * Eine Einheit: Titel, beim Ausweichtraining «Statt …», darunter Dauer und
 * (ausser heute) Zustand. «satz» steht darunter, wenn er da ist. Der Knopf
 * «Kurs fällt aus?» steht immer als Letztes im Block.
 */
function einheitBlock(dokument, einheit, {
  satz = '', mitTitel = '', umschalten = null, feedback = null, auswertung = null,
} = {}) {
  const block = element(dokument, 'div', 'einheit');
  // Mit Auswertung (Spec 007): Titel der Auswertung, statt der Dauer aus dem Plan die Zahlen
  block.append(element(dokument, 'h3', 'training-titel', auswertung?.anzeige.titel ?? einheit.titel));
  if (einheit.stattTitel) block.append(element(dokument, 'p', 'einheit-statt', `Statt ${einheit.stattTitel}`));
  const zeile = element(dokument, 'div', 'einheit-zeile');
  if (!auswertung) zeile.append(element(dokument, 'span', 'einheit-dauer', einheit.dauer));
  // Eine gespeicherte Rückmeldung gilt vor der Auswertung, die vor «erledigt» aus dem Plan, auch heute
  const erledigt = feedback?.erledigt ?? (auswertung ? erledigtBestimmen(null, true) : null);
  if (erledigt) zeile.append(etikett(dokument, { zustand: 'erledigt', zustandWort: erledigt.wort }));
  else if (einheit.zustandWort) zeile.append(etikett(dokument, einheit));
  if (zeile.children.length > 0) block.append(zeile);
  const ruhig = erledigt ? ruhigZeile(dokument, erledigt.ruhig, 'einheit-feedback') : null;
  if (ruhig) block.append(ruhig);
  if (satz) block.append(infoSatz(dokument, satz));
  if (auswertung) {
    // Ist die Auswertung offen, steht das Feedback nur an ihrem Ende, sonst am bisherigen Ort
    block.append(...auswertungTeile(dokument, auswertung, { mitTitel, feedback }));
  } else if (feedback) {
    // «Feedback geben» und das offene Formular stehen vor «Kurs fällt aus?»
    block.append(...feedback.teile);
  }
  if (einheit.ausweichKnopf && umschalten) {
    const knopf = ausweichKnopf(dokument, einheit, mitTitel);
    knopf.addEventListener('click', () => umschalten(einheit.schluessel));
    block.append(knopf);
  }
  return block;
}

/**
 * Die wichtigsten Zahlen (Spec 007, Abschnitt 2): Zahl gross, Einheit klein darunter, eine bis vier
 * Spalten. Vorlesegeräte hören pro Zahl einen ganzen Satz, zum Beispiel «Pace 6:14 pro km».
 */
function zahlenElement(dokument, zahlen) {
  const liste = element(dokument, 'ul', `auswertung-zahlen auswertung-zahlen--${zahlen.length}`);
  liste.setAttribute('role', 'list');
  for (const zahl of zahlen) {
    const punkt = element(dokument, 'li', 'auswertung-zahl');
    const sichtbar = element(dokument, 'span', 'zahl-teile');
    sichtbar.setAttribute('aria-hidden', 'true');
    sichtbar.append(element(dokument, 'span', 'zahl-gross', zahl.gross), element(dokument, 'span', 'zahl-klein', zahl.klein));
    punkt.append(sichtbar, element(dokument, 'span', 'nur-vorlesen', zahl.vorlesen));
    liste.append(punkt);
  }
  return liste;
}

/**
 * Herzfrequenzzonen als Tabelle: Zone 5 oben, Pulsbereich, Balken und Zeit. Über den Spalten
 * «bpm» und «Zeit». Die Zonen unterscheiden sich durch ihr Wort, alle Balken sind im Hauptrot.
 * Der Balken ist nur fürs Auge. Eine Zone ohne Zeit hat «–» und einen leeren Balken.
 */
function zonenElement(dokument, zonen) {
  const bereich = element(dokument, 'div', 'zonen');
  bereich.append(element(dokument, 'h4', 'auswertung-titel', ZONEN_TITEL));
  const tabelle = element(dokument, 'table', 'zonen-tabelle');
  const spaltenKopf = (klasse, text, vorlesen = '') => {
    const zelle = element(dokument, 'th', klasse, text);
    zelle.setAttribute('scope', 'col');
    if (vorlesen) zelle.append(element(dokument, 'span', 'nur-vorlesen', vorlesen));
    return zelle;
  };
  const balkenKopf = spaltenKopf('zonen-balken-zelle');
  balkenKopf.setAttribute('aria-hidden', 'true');
  const kopfZeile = element(dokument, 'tr');
  kopfZeile.append(
    spaltenKopf('zonen-name', '', 'Zone'), spaltenKopf('zonen-bereich', 'bpm'), balkenKopf, spaltenKopf('zonen-zeit', 'Zeit'),
  );
  const kopf = element(dokument, 'thead');
  kopf.append(kopfZeile);
  const rumpf = element(dokument, 'tbody');
  for (const zone of zonen) {
    const zeile = element(dokument, 'tr', 'zonen-zeile');
    const name = element(dokument, 'th', 'zonen-name', zone.name);
    name.setAttribute('scope', 'row');
    const balkenZelle = element(dokument, 'td', 'zonen-balken-zelle');
    balkenZelle.setAttribute('aria-hidden', 'true');
    const balken = element(dokument, 'span', 'zonen-balken');
    // Mit Zeit nie schmaler als der Balken hoch ist, ohne Zeit leer
    const fuellung = element(dokument, 'span', zone.ohneZeit ? 'zonen-fuellung zonen-fuellung--leer' : 'zonen-fuellung');
    fuellung.style.width = `${zone.anteil}%`;
    balken.append(fuellung);
    balkenZelle.append(balken);
    const zeit = element(dokument, 'td', zone.ohneZeit ? 'zonen-zeit zonen-zeit--ohne' : 'zonen-zeit');
    if (zone.ohneZeit) {
      const strich = element(dokument, 'span', '', zone.zeit);
      strich.setAttribute('aria-hidden', 'true');
      zeit.append(strich, element(dokument, 'span', 'nur-vorlesen', 'keine Zeit'));
    } else {
      zeit.textContent = zone.zeit;
    }
    zeile.append(name, element(dokument, 'td', 'zonen-bereich', zone.bereich), balkenZelle, zeit);
    rumpf.append(zeile);
  }
  tabelle.append(kopf, rumpf);
  bereich.append(tabelle);
  return bereich;
}

/** «Dein Coach»: höchstens 3 Absätze, darunter ruhig die Herkunft. Alles als Text, nie als HTML. */
function coachElement(dokument, coach) {
  const karte = element(dokument, 'div', 'coach');
  karte.append(element(dokument, 'h4', 'coach-titel', COACH_TITEL));
  for (const absatz of coach.absaetze) karte.append(element(dokument, 'p', 'coach-absatz', absatz));
  if (coach.herkunft) karte.append(element(dokument, 'p', 'coach-herkunft', coach.herkunft));
  return karte;
}

/**
 * Teile einer Einheit mit Auswertung (Spec 007, Abschnitte 1 und 2): ruhig Ort und «geplant waren …»,
 * die Zahlen, der Knopf «Auswertung ansehen» und darunter die Auswertung zum Aufklappen mit Puls,
 * Zonen, Pace, Coach und Feedback. Zugeklappt steht das Feedback zurückhaltend unter dem Knopf, aufgeklappt nur
 * am Ende der Auswertung, dort als Hauptaktion. Der Knopf bleibt beim Auf- und Zuklappen am Ort.
 * «auswertung»: { anzeige, kennung, offen, zurueck, umschalten, karten, karteGezeigt, coachWartet }.
 * coachWartet: «schreibt» oder «ohne-text», solange der Text vom Coach fehlt (Spec 008), sonst null. zurueck: ein
 * Formular ist offen. karten: geprüfte Kartenbilder oder null. karteGezeigt(element): die offene Karte
 * meldet sich, damit sie neu gezeichnet wird, wenn die Kartenbilder kommen (Spec 007, 7-5).
 */
function auswertungTeile(dokument, auswertung, { mitTitel, feedback }) {
  const { anzeige, kennung, offen } = auswertung;
  const teile = [];
  const ort = ruhigZeile(dokument, anzeige.ortGeplant, 'auswertung-ort');
  if (ort) teile.push(ort);
  teile.push(zahlenElement(dokument, anzeige.zahlen));
  const knopf = hauptknopf(dokument, offen ? AUSWERTUNG_SCHLIESSEN : AUSWERTUNG_ANSEHEN, mitTitel ? `, ${mitTitel}` : '');
  knopf.classList.add('auswertung-knopf');
  // Aufgeklappt führt das Feedback, bei offenem Formular «Feedback speichern»
  if (offen || auswertung.zurueck) knopf.classList.add('hauptknopf--zurueck');
  knopf.setAttribute('aria-expanded', String(offen));
  knopf.setAttribute('aria-controls', kennung);
  knopf.setAttribute('data-fokus', `auswertung:${kennung}`);
  knopf.addEventListener('click', () => auswertung.umschalten());
  teile.push(knopf);

  const inhalt = element(dokument, 'div', 'auswertung');
  inhalt.id = kennung;
  inhalt.hidden = !offen;
  // Reihenfolge der Spec (Abschnitt 2): Karte, Puls, Zonen, Pace, Coach, Feedback
  if (anzeige.karte) {
    const karte = streckeElement(dokument, anzeige.karte, auswertung.karten ?? null);
    inhalt.append(karte);
    if (offen) auswertung.karteGezeigt?.(karte);
  }
  if (anzeige.puls) inhalt.append(kurveElement(dokument, anzeige.puls));
  if (anzeige.zonen) inhalt.append(zonenElement(dokument, anzeige.zonen));
  if (anzeige.pace) inhalt.append(kurveElement(dokument, anzeige.pace));
  if (anzeige.coach) inhalt.append(coachElement(dokument, anzeige.coach));
  // Spec 008: Solange der Text vom Coach fehlt, an seiner Stelle «Dein Coach schreibt noch.»
  else if (auswertung.coachWartet) inhalt.append(coachWartetElement(dokument, auswertung.coachWartet));
  teile.push(inhalt);
  const feedbackTeile = feedback?.teile ?? [];
  if (offen) {
    for (const teil of feedbackTeile) {
      if (teil.classList.contains('feedback-knopf') && teil.getAttribute('aria-disabled') !== 'true') {
        teil.classList.add('feedback-knopf--haupt');
      }
    }
    inhalt.append(...feedbackTeile);
  } else {
    teile.push(...feedbackTeile);
  }
  return teile;
}

/**
 * Zurückhaltender Knopf «Feedback geben» oder «Feedback ändern» (Spec 006, Abschnitt 1).
 * Den Stift zeichnet stil.css, nur fürs Auge. Bei mehreren Einheiten hören Vorlesegeräte den Titel.
 * Ist das Formular offen, steht es an Stelle des Knopfs (Spec 007, Abschnitt 1).
 */
function feedbackKnopfElement(dokument, knopf, { mitTitel }) {
  const neu = element(dokument, 'button', 'feedback-knopf');
  neu.type = 'button';
  neu.setAttribute('data-fokus', `feedback:${knopf.schluessel}`);
  neu.append(knopf.text);
  if (mitTitel) neu.append(element(dokument, 'span', 'nur-vorlesen', `, ${mitTitel}`));
  return neu;
}

/**
 * Gesperrter Knopf mit Grund darunter (Spec 006, Abschnitt 4): grau mit Schloss statt Stift,
 * aria-disabled und mit der Tastatur erreichbar. Tippen tut nichts. Der Grund hängt am Knopf.
 */
function gesperrtTeile(dokument, knopf, { mitTitel }) {
  const neu = feedbackKnopfElement(dokument, knopf, { mitTitel });
  neu.classList.add('feedback-knopf--gesperrt');
  neu.setAttribute('aria-disabled', 'true');
  const grund = element(dokument, 'p', 'feedback-grund', knopf.gesperrt);
  grund.id = `feedback-grund-${knopf.schluessel.replace('/', '-')}`;
  neu.setAttribute('aria-describedby', grund.id);
  return [neu, grund];
}

/** Liste ohne sichtbare Nummern. role="list", damit Vorlesegeräte sie trotzdem als Liste erkennen. */
function liste(dokument, tag, klasse) {
  const neu = element(dokument, tag, klasse);
  neu.setAttribute('role', 'list');
  return neu;
}

/**
 * Ruhige Angaben auf einer fliessenden Zeile, zum Beispiel «Pro · Pause 2 min».
 * Den Punkt zeichnet stil.css vor jedem weiteren Stück. Bricht ein Stück in
 * eine neue Zeile, fällt sein Punkt weg: Nie hängt ein «·» am Zeilenende.
 * Vorlesegeräte hören « · » als unsichtbaren Text. null, wenn nichts da ist.
 */
function ruhigZeile(dokument, texte, klasse = '') {
  if (texte.length === 0) return null;
  const zeile = element(dokument, 'p', klasse ? `ruhig ${klasse}` : 'ruhig');
  texte.forEach((text, i) => {
    if (i > 0) zeile.append(element(dokument, 'span', 'nur-vorlesen', ' · '));
    zeile.append(element(dokument, 'span', 'ruhig-stueck', text));
  });
  return zeile;
}

/** Grosse Zahl mit kleiner Einheit daneben, zum Beispiel «20» und «Wdh.». */
function zahlMitEinheit(dokument, klasse, gross, klein) {
  const wert = element(dokument, 'span', klasse, gross);
  if (klein) wert.append(element(dokument, 'span', 'wert-einheit', klein));
  return wert;
}

/**
 * Eine Zeile (Spec 005, Abschnitt 1): oben links der Name, rechts Menge und
 * Gewicht. Darunter über die ganze Breite km/h und ruhig der Rest. So hängt
 * nur am Namen, ob die Werte unter ihn rutschen. Die Werte sind für
 * Vorlesegeräte versteckt, sie hören Menge und Gewicht direkt nach dem Namen.
 * Reihenfolge im Code wie auf dem Bildschirm: Name, Werte, darunter der Rest.
 */
function zeileElement(dokument, zeile) {
  const punkt = element(dokument, 'li', 'zeile');
  const name = element(dokument, 'p', 'zeile-name', zeile.name);
  const vorlesen = [zeile.menge?.vorlesen, zeile.gewicht?.vorlesen].filter(Boolean);
  if (vorlesen.length > 0) name.append(element(dokument, 'span', 'nur-vorlesen', `: ${vorlesen.join(', ')}`));
  const unten = element(dokument, 'div', 'zeile-unten');
  // Grund zum Gewicht (Spec 006, Abschnitt 2): eigene ruhige Zeile, vor allen anderen Angaben
  if (zeile.grund) unten.append(element(dokument, 'p', 'zeile-grund', zeile.grund));
  if (zeile.tempo) {
    unten.append(element(dokument, 'p', 'zeile-tempo', zeile.tempo.kmh));
    // Pace und Steigung als eigene Stücke, damit der Punkt dazwischen nie am Zeilenende hängt
    unten.append(ruhigZeile(dokument, zeile.tempo.darunter.split(' · ')));
  }
  const rest = ruhigZeile(dokument, zeile.ruhig);
  if (rest) unten.append(rest);

  const werte = element(dokument, 'div', 'zeile-werte');
  werte.setAttribute('aria-hidden', 'true');
  werte.append(zeile.menge ? zahlMitEinheit(dokument, 'zeile-menge', zeile.menge.gross, zeile.menge.klein)
    : element(dokument, 'span', 'zeile-menge'));
  const gewicht = element(dokument, 'span', 'zeile-gewicht');
  if (zeile.gewicht) {
    const klasse = zeile.gewicht.unbekannt ? 'gewicht-zahl gewicht-zahl--unbekannt' : 'gewicht-zahl';
    gewicht.append(zahlMitEinheit(dokument, klasse, zeile.gewicht.gross, zeile.gewicht.klein));
    if (zeile.gewicht.zusatz) gewicht.append(element(dokument, 'span', 'gewicht-zusatz', zeile.gewicht.zusatz));
    // «Vorschlag» auf eigener Zeile unter «pro Hand»: In der schmalen Spalte hätte beides nebeneinander keinen Platz
    if (zeile.gewicht.vorschlag) gewicht.append(element(dokument, 'span', 'gewicht-zusatz', VORSCHLAG_WORT));
  }
  werte.append(gewicht);
  punkt.append(name, werte);
  if (unten.children.length > 0) punkt.append(unten);
  return punkt;
}

/**
 * Ein Rahmen um Runden (Spec 005, Abschnitt 2): Kopf mit Rundenzahl und Pause,
 * ruhig der Name, dann die Teile als Zeilen, unten ruhig Puls, Anstrengung,
 * Reserve und Hinweis des Schritts.
 */
function rahmenElement(dokument, rahmen) {
  const punkt = element(dokument, 'li', 'rahmen');
  const kopf = element(dokument, 'div', 'rahmen-kopf');
  kopf.append(element(dokument, 'p', 'rahmen-titel', rahmen.kopf));
  if (rahmen.pause) kopf.append(element(dokument, 'p', 'rahmen-pause', rahmen.pause));
  punkt.append(kopf);
  const unterKopf = ruhigZeile(dokument, rahmen.unterKopf, 'rahmen-unterkopf');
  if (unterKopf) punkt.append(unterKopf);
  // Grund zum Gewicht des Rahmens selbst: eigene Zeile wie in den Zeilen
  if (rahmen.grund) punkt.append(element(dokument, 'p', 'zeile-grund rahmen-grund', rahmen.grund));
  const teile = liste(dokument, 'ul', 'rahmen-teile');
  for (const teil of rahmen.teile) teile.append(zeileElement(dokument, teil));
  punkt.append(teile);
  const unten = ruhigZeile(dokument, rahmen.unten, 'rahmen-unten');
  if (unten) punkt.append(unten);
  return punkt;
}

/**
 * Schritte einer Einheit als Zeilen und Rahmen. Der Satz zum «?» steht einmal
 * pro Einheit: unter der ersten Zeile oder als Letztes im ersten Rahmen mit
 * unbekanntem Gewicht. «ladefehler»: Darunter steht, dass die letzten Gewichte nicht laden.
 */
function schritteListe(dokument, anzeigen, ladefehler = false) {
  const ol = liste(dokument, 'ol', 'schritte-liste');
  const breite = gewichtBreiteBestimmen(anzeigen);
  if (breite) ol.style.setProperty('--gewicht-breite', breite);
  else ol.classList.add('schritte-liste--ohne-gewicht');
  const hinweis = gewichtHinweisBestimmen(anzeigen);
  const mitHinweis = anzeigen.find((anzeige) => anzeige.gewichtUnbekannt);
  for (const anzeige of anzeigen) {
    const punkt = anzeige.art === 'rahmen' ? rahmenElement(dokument, anzeige) : zeileElement(dokument, anzeige);
    if (hinweis && anzeige === mitHinweis) {
      punkt.append(infoSatz(dokument, hinweis));
      if (ladefehler) punkt.append(warnSatz(dokument, 'gewichte-fehler', GEWICHTE_LADEFEHLER));
    }
    ol.append(punkt);
  }
  return ol;
}

// Namensraum für SVG. Er wird erst beim Laufen zusammengesetzt: Die gebaute Seite
// enthält so keine Adresse (Spec 001, Kriterium 2). Geladen wird darüber nichts.
const SVG = ['http:', '', 'www.w3.org', '2000', 'svg'].join('/');

/**
 * Eine Figur des Körperbilds als SVG. Nur fürs Auge: Vorlesegeräte hören die Worte.
 * Die Formen und Zahlen sind fest (koerperbild.js), aus dem Plan kommt nur die Stufe
 * 0, 1 oder 2, und die wird zur Klasse. Kein Text in der Figur.
 */
function figurElement(dokument, formen, seite) {
  const svg = dokument.createElementNS(SVG, 'svg');
  svg.setAttribute('class', `koerperbild-figur koerperbild-figur--${seite}`);
  svg.setAttribute('viewBox', FIGUR_RAHMEN.viewBox);
  svg.setAttribute('width', String(FIGUR_RAHMEN.breite));
  svg.setAttribute('height', String(FIGUR_RAHMEN.hoehe));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const { form, masse, stufe } of formen) {
    const teil = dokument.createElementNS(SVG, form);
    for (const [name, wert] of Object.entries(masse)) teil.setAttribute(name, String(wert));
    teil.setAttribute('class', `kb-form kb-form--${stufe}`);
    svg.append(teil);
  }
  return svg;
}

/**
 * Eine Zeile «Viel: …» oder «Etwas: …» mit Zeichen davor, das Wort halbfett.
 * Das Zeichen ist nur fürs Auge.
 */
function belastungZeile(dokument, wort, bereiche, stufe) {
  const zeile = element(dokument, 'p', 'koerperbild-zeile');
  const zeichen = element(dokument, 'span', `belastung-zeichen belastung-zeichen--${stufe}`);
  zeichen.setAttribute('aria-hidden', 'true');
  zeile.append(zeichen, element(dokument, 'span', 'koerperbild-wort', `${wort}:`), ` ${bereiche.join(', ')}`);
  return zeile;
}

/**
 * Körperbild einer Einheit (Spec 005, Abschnitt 3): links die Worte und der Satz,
 * rechts die Figuren vorne und hinten. null ohne gültige Belastung: Dann gibt es
 * keine Figuren, keine Worte, keinen Satz und kein leeres Element.
 */
function koerperbildElement(dokument, belastung) {
  if (!belastung) return null;
  const bild = element(dokument, 'div', 'koerperbild');
  const worte = element(dokument, 'div', 'koerperbild-worte');
  worte.append(element(dokument, 'span', 'nur-vorlesen', 'Belastung dieser Einheit: '));
  if (belastung.viel.length > 0) worte.append(belastungZeile(dokument, 'Viel', belastung.viel, 'viel'));
  if (belastung.etwas.length > 0) worte.append(belastungZeile(dokument, 'Etwas', belastung.etwas, 'etwas'));
  worte.append(element(dokument, 'p', 'koerperbild-satz', BELASTUNG_SATZ));
  const figuren = element(dokument, 'div', 'koerperbild-figuren');
  const { vorne, hinten } = figurenBestimmen(belastung.stufen);
  figuren.append(figurElement(dokument, vorne, 'vorne'), figurElement(dokument, hinten, 'hinten'));
  bild.append(worte, figuren);
  return bild;
}

/** Eine Quelle: mit sicherer Adresse ein Link, sonst nur Text. */
function quelleElement(dokument, quelle) {
  const punkt = element(dokument, 'li', 'quelle');
  if (!quelle.url) {
    punkt.append(element(dokument, 'span', 'quelle-text', quelle.text));
    return punkt;
  }
  const link = element(dokument, 'a', 'quelle-link', quelle.text);
  link.setAttribute('href', quelle.url);
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener noreferrer');
  punkt.append(link);
  return punkt;
}

/**
 * «Warum?» zum Aufklappen: Satz, Quellen und Herkunft. Zurückhaltend, keine Hauptaktion.
 * «titel» hören Vorlesegeräte mit, wenn mehrere Einheiten am Tag sind.
 */
function warumBlock(dokument, warum, kennung, titel) {
  const block = element(dokument, 'div', 'warum');
  const knopf = element(dokument, 'button', 'warum-knopf');
  knopf.type = 'button';
  knopf.append('Warum?');
  if (titel) knopf.append(element(dokument, 'span', 'nur-vorlesen', ` ${titel}`));
  knopf.setAttribute('aria-expanded', 'false');
  knopf.setAttribute('aria-controls', kennung);
  knopf.setAttribute('data-fokus', kennung);

  const inhalt = element(dokument, 'div', 'warum-inhalt');
  inhalt.id = kennung;
  inhalt.hidden = true;
  inhalt.append(element(dokument, 'p', 'warum-satz', warum.satz));
  if (warum.quellen.length > 0) {
    const quellen = liste(dokument, 'ul', 'quellen');
    for (const quelle of warum.quellen) quellen.append(quelleElement(dokument, quelle));
    inhalt.append(quellen);
  }
  if (warum.herkunft) inhalt.append(element(dokument, 'p', 'warum-herkunft', warum.herkunft));

  knopf.addEventListener('click', () => {
    const aufklappen = inhalt.hidden;
    inhalt.hidden = !aufklappen;
    knopf.setAttribute('aria-expanded', String(aufklappen));
  });
  block.append(knopf, inhalt);
  return block;
}

/**
 * Aufklappbare Schritte. Bei mehreren Einheiten steht der Titel über ihren Schritten.
 * Das Körperbild steht pro Einheit als Erstes, direkt unter dem Titel.
 * «vorschlag»: { liste, fehler, tagIso }. Mit geladenen Rückmeldungen («liste») bekommen Übungen
 * ihren Gewichtsvorschlag (Spec 006, Abschnitt 2). «fehler»: Die Rückmeldungen laden nicht.
 */
function schritteBlock(dokument, einheiten, vorschlag = { liste: null, fehler: false, tagIso: '' }) {
  const bereich = element(dokument, 'div', 'schritte');
  bereich.id = 'schritte';
  bereich.hidden = true;
  const mehrere = einheiten.length > 1;
  einheiten.forEach((einheit, i) => {
    const teil = element(dokument, 'div', 'schritte-einheit');
    if (mehrere) teil.append(element(dokument, 'h4', 'schritte-titel', einheit.titel));
    const bild = koerperbildElement(dokument, einheit.belastung);
    if (bild) teil.append(bild);
    const anzeigen = vorschlag.liste
      ? anzeigenMitVorschlag(einheit.anzeigen, { einheitDatum: vorschlag.tagIso, liste: vorschlag.liste })
      : einheit.anzeigen;
    teil.append(einheit.schritte.length === 0
      ? infoSatz(dokument, einheit.ohneSchritteSatz)
      : schritteListe(dokument, anzeigen, vorschlag.fehler && uebungOhneGewicht(anzeigen)));
    if (einheit.warum) teil.append(warumBlock(dokument, einheit.warum, `warum-${i + 1}`, mehrere ? einheit.titel : ''));
    bereich.append(teil);
  });
  return bereich;
}

/** Hauptknopf: volle Breite, einzige Hauptaktion im Bereich. «vorlesen» hören nur Vorlesegeräte. */
function hauptknopf(dokument, text, vorlesen = '') {
  const knopf = element(dokument, 'button', 'hauptknopf');
  knopf.type = 'button';
  knopf.append(text);
  if (vorlesen) knopf.append(element(dokument, 'span', 'nur-vorlesen', vorlesen));
  return knopf;
}

/**
 * Trainingsbereich, wenn kein Plan zu zeigen ist: beim Laden, bei einem Fehler,
 * wenn der Plan fehlt, unlesbar oder zu neu ist. Gibt false zurück, wenn ein Plan da ist.
 * «nochmals» wird bei «Nochmals versuchen» gerufen.
 */
function ohnePlanZeigen(dokument, bereich, zustand, nochmals) {
  const titel = (text) => element(dokument, 'h3', 'training-titel', text);
  const satz = (text) => element(dokument, 'p', 'training-satz', text);
  switch (zustand) {
    case 'laden':
      bereich.replaceChildren(titel(LADEN_TITEL));
      return true;
    case 'fehler': {
      // Ruhiger Hinweis in Bernstein, mit «!» und Wort (Leitsätze 10 und 12)
      const kasten = element(dokument, 'div', 'warnung');
      kasten.append(element(dokument, 'h3', 'training-titel warnung-titel', FEHLER_TITEL), satz(FEHLER_SATZ));
      const knopf = hauptknopf(dokument, NOCHMALS_KNOPF, ' Plan laden');
      knopf.setAttribute('data-fokus', 'nochmals');
      knopf.addEventListener('click', nochmals);
      bereich.replaceChildren(kasten, knopf);
      return true;
    }
    case 'fehlt':
      bereich.replaceChildren(titel(OHNE_PLAN_TITEL), satz(FEHLT_SATZ), satz(IM_CHAT_FRAGEN));
      return true;
    case 'unlesbar':
      bereich.replaceChildren(titel(UNLESBAR_TITEL), satz(UNLESBAR_SATZ), satz(IM_CHAT_FRAGEN));
      return true;
    case 'zu-neu':
      bereich.replaceChildren(titel(ZU_NEU_TITEL), satz(ZU_NEU_SATZ), satz(ZU_NEU_TUN));
      return true;
    default:
      return false;
  }
}

/**
 * Trainingsbereich für einen Tag. Wird bei jedem Tageswechsel neu gebaut,
 * darum sind die Schritte danach wieder zugeklappt.
 * «wahl»: { gewaehlt, offen, umschalten, nochmals, liste, gewichteFehler, schmerzHinweis }.
 * liste: geordnete Rückmeldungen oder null, solange sie nicht da sind. schmerzHinweis: Satz über
 * dem Training von heute und kommenden Tagen (Spec 006, Abschnitt 3) oder null. gewaehlt sind die Einheiten mit
 * «Kurs fällt aus?», offen heisst: die Schritte stehen aufgeklappt da (nach
 * «Kurs fällt aus?»). umschalten wird mit dem Schlüssel der Einheit gerufen.
 * Bedienelemente tragen «data-fokus», damit der Fokus nach dem Neubau zurückfindet.
 */
function trainingZeigen(dokument, bereich, wochenplan, tagIso, heuteIso, wahl) {
  if (ohnePlanZeigen(dokument, bereich, wochenplan.zustand, wahl.nochmals)) return;
  const training = trainingBestimmen(wochenplan.einheiten, tagIso, heuteIso, wahl.gewaehlt);
  if (training.art === 'ohne-plan') {
    bereich.replaceChildren(
      element(dokument, 'h3', 'training-titel', OHNE_PLAN_TITEL),
      element(dokument, 'p', 'training-satz', OHNE_PLAN_KURZ),
    );
    return;
  }
  const mehrere = training.einheiten.length > 1;
  // Geprüfte Einheiten des Tags, in derselben Reihenfolge wie training.einheiten
  const roh = trainingsDesTags(wochenplan.einheiten, tagIso);
  const doppelt = doppelteIds(roh);
  // Pro Einheit genau einmal: Das Feedback platziert dabei ein offenes Formular
  const blockOptionen = (einheit, satz = '') => {
    const angaben = { anzeige: einheit, einheit: roh[training.einheiten.indexOf(einheit)], doppelt, tagIso, mehrere };
    return {
      satz,
      mitTitel: mehrere ? einheit.titel : '',
      umschalten: wahl.umschalten,
      feedback: wahl.feedback?.(angaben) ?? null,
      auswertung: wahl.auswertung?.(angaben) ?? null,
    };
  };
  // Lassen sich die Auswertungen nicht laden: einmal pro Tag unter der letzten Einheit (Spec 007)
  const auswertungFehler = () => (auswertungLadefehlerZeigen({
    einheiten: roh, tagIso, heuteIso, doppelt, stand: wahl.auswertungStand,
  }) ? [warnSatz(dokument, 'auswertung-fehler', AUSWERTUNG_LADEFEHLER)] : []);

  const teile = [element(dokument, 'p', 'training-tag', training.tag)];
  if (training.art === 'ruhetag') {
    teile.push(
      element(dokument, 'h3', 'training-titel', 'Ruhetag'),
      element(dokument, 'p', 'training-satz', 'Kein Training geplant.'),
    );
    bereich.replaceChildren(...teile);
    return;
  }
  // Hinweis nach Schmerzen: über dem Training von heute und kommenden Tagen, vor der ersten Einheit
  if (wahl.schmerzHinweis && tagIso >= heuteIso) teile.push(warnSatz(dokument, 'schmerz-hinweis', wahl.schmerzHinweis));

  // Hat keine Einheit Schritte, «Warum?» oder Belastung, gibt es keinen Knopf, der ins Leere führt.
  // Dann steht bei jeder Einheit direkt, was fehlt. Eine Belastung zählt als Inhalt (eigene
  // Auslegung): Das Körperbild steht nach «Training ansehen», darunter der Satz, was fehlt.
  const hatInhalt = training.einheiten.some((einheit) => einheit.schritte.length > 0 || einheit.warum || einheit.belastung);
  if (!hatInhalt) {
    // Der Satz gehört in den Block seiner Einheit, damit Abstand und Linie zwischen Einheiten greifen
    for (const einheit of training.einheiten) {
      teile.push(einheitBlock(dokument, einheit, blockOptionen(einheit, einheit.ohneSchritteSatz)));
    }
    bereich.replaceChildren(...teile, ...auswertungFehler());
    return;
  }

  const optionen = training.einheiten.map((einheit) => blockOptionen(einheit));
  teile.push(...training.einheiten.map((einheit, i) => einheitBlock(dokument, einheit, optionen[i])));
  teile.push(...auswertungFehler());
  const knopf = hauptknopf(dokument, '');
  // Ist das Formular offen, ist «Feedback speichern» die Hauptaktion: «Training ansehen» tritt zurück.
  // Ebenso, wenn jede Einheit des Tags (ausser «Ruhe») eine Auswertung hat: Dann führt «Auswertung
  // ansehen». Ist noch eine ohne, bleibt «Training ansehen» die Hauptaktion des Trainings (Spec 007).
  const mitAuswertung = optionen.filter((o) => o.auswertung !== null).length;
  const alleAusgewertet = mitAuswertung > 0
    && training.einheiten.every((_, i) => optionen[i].auswertung !== null || roh[i]?.art === 'ruhe');
  if (wahl.formularOffen?.() || alleAusgewertet) knopf.classList.add('hauptknopf--zurueck');
  knopf.setAttribute('aria-controls', 'schritte');
  knopf.setAttribute('data-fokus', 'training');
  const schritte = schritteBlock(dokument, training.einheiten, {
    liste: wahl.liste ?? null, fehler: wahl.gewichteFehler === true, tagIso,
  });
  const aufklappen = (offen) => {
    schritte.hidden = !offen;
    knopf.setAttribute('aria-expanded', String(offen));
    knopf.textContent = offen ? 'Training schliessen' : 'Training ansehen';
  };
  aufklappen(wahl.offen);
  knopf.addEventListener('click', () => {
    // «Training schliessen» schliesst auch ein offenes Formular, bei Eingaben erst nach der Nachfrage
    if (!schritte.hidden && wahl.trainingSchliessen?.()) return;
    aufklappen(schritte.hidden);
    // Zugeklappt: Eine Auswertung, die inzwischen gekommen ist, erscheint jetzt (Spec 007)
    if (schritte.hidden) wahl.trainingZu?.();
  });
  // Mehrere Einheiten: eine Linie vor dem Knopf zeigt, dass er zum ganzen Tag gehört (Spec 007)
  if (training.einheiten.length > 1) {
    const trenner = element(dokument, 'div', 'training-trenner');
    trenner.setAttribute('aria-hidden', 'true');
    teile.push(trenner);
  }
  teile.push(knopf, schritte);
  bereich.replaceChildren(...teile);
}

/**
 * Eine Karte: Name und Wert, darunter der Balken, darunter Einordnung und Stand.
 * Fehlt der Wert: «Noch keine Daten», kein Balken, dafür der Satz, was fehlt.
 */
function karteElement(dokument, karte) {
  const punkt = element(dokument, 'li', 'karte');
  punkt.setAttribute('data-karte', karte.kennung);
  const zeile = element(dokument, 'div', 'karte-zeile');
  const wert = karte.wertText === null
    ? element(dokument, 'span', 'karte-wert karte-wert--leer', KEINE_DATEN)
    : element(dokument, 'span', 'karte-wert', karte.wertText);
  zeile.append(element(dokument, 'span', 'karte-name', karte.name), wert);
  punkt.append(zeile);

  // Der Balken ist nur fürs Auge, Wert und Satz sagen dasselbe in Worten.
  if (karte.balken !== null) {
    const balken = element(dokument, 'div', 'balken');
    balken.setAttribute('aria-hidden', 'true');
    const fuellung = element(dokument, 'div', 'balken-fuellung');
    fuellung.style.width = `${karte.balken}%`;
    balken.append(fuellung);
    punkt.append(balken);
  }

  const satz = element(dokument, 'p', 'karte-satz');
  satz.append(element(dokument, 'span', 'karte-einordnung', karte.satz));
  if (karte.stand) satz.append(element(dokument, 'span', 'karte-stand', karte.stand));
  punkt.append(satz);
  return punkt;
}

/** «Meine Karten» mit der Standardauswahl. Wird einmal gebaut, beim Tageswechsel nicht angefasst. */
function kartenFuellen(dokument, kartendaten, heuteIso) {
  const karten = kartenBestimmen(standardAuswahl(), kartendaten, heuteIso);
  dokument.getElementById('karten').replaceChildren(...karten.map((karte) => karteElement(dokument, karte)));
}

/** Erstes Element mit diesem «data-fokus» unter «wurzel», oder null. */
function fokusSuchen(wurzel, wert) {
  for (const kind of wurzel.children) {
    if (kind.getAttribute('data-fokus') === wert) return kind;
    const tiefer = fokusSuchen(kind, wert);
    if (tiefer) return tiefer;
  }
  return null;
}

/**
 * Was der Trainingsbereich zeigt. «stand» kommt vom Lader (planspeicher.js):
 * laden, fehler, fehlt, unlesbar oder da (mit «daten», dem Plan-Dokument).
 * Ein Dokument, das sich nicht lesen lässt, heisst «unlesbar». Ohne Dokument
 * (lokal ohne Testplan) bleibt es bei «ohne-plan».
 */
function wochenplanAus(stand, heuteIso) {
  if (stand.zustand !== 'da') return { zustand: stand.zustand, einheiten: null };
  const wochenplan = wochenplanBestimmen(stand.daten, heuteIso);
  if (wochenplan.zustand === 'ohne-plan' && stand.daten !== null && stand.daten !== undefined) {
    return { zustand: 'unlesbar', einheiten: null };
  }
  return wochenplan;
}

/** Solange unklar ist, ob es einen Plan gibt, hören Vorlesegeräte bei jedem Tag diesen Text. */
const OFFEN = { laden: LADEN_TITEL, fehler: FEHLER_TITEL };

/** Satz für Vorlesegeräte, wenn kein Plan zu zeigen ist. */
const ANSAGE = {
  laden: LADEN_TITEL,
  fehler: FEHLER_SATZ,
  fehlt: FEHLT_SATZ,
  unlesbar: UNLESBAR_SATZ,
  'zu-neu': ZU_NEU_SATZ,
};

/** Schlüssel aller Einheiten der Woche, die ein Ausweichtraining haben. */
function ausweichSchluessel(einheiten, heuteIso) {
  const schluessel = new Set();
  for (const tag of wocheBerechnen(heuteIso)) {
    trainingsDesTags(einheiten, tag.iso).forEach((einheit, position) => {
      if (einheit.ausweich) schluessel.add(einheitSchluessel(einheit, tag.iso, position));
    });
  }
  return schluessel;
}

/** Montag der Woche um «iso», um zu erkennen, ob ein neuer Tag in einer neuen Woche liegt. */
const montagVon = (iso) => wocheBerechnen(iso)[0].iso;

/**
 * Startseite, die sich später ändern lässt: neuer Plan, neuer Tag.
 * Am Anfang steht im Trainingsbereich «Plan wird geladen».
 * @param {Document} dokument
 * @param {string} heuteStart zum Beispiel «2026-12-31»
 * @param {object} kopf aus kopfBestimmen oder kopfOhneLiveDaten (kopf.js)
 * @param {{ nochmals?: () => void, feedback?: { speichern: Function, verwerfen?: Function,
 *   jetzt: () => Date, fenster?: object, diktat?: object, touch?: () => boolean } | null,
 *   kartenHolen?: () => Promise<{ schluessel: string, daten: unknown }[]> }} [optionen]
 *   «nochmals» lädt nach «Nochmals versuchen» neu. Nur mit «feedback» gibt es den Knopf
 *   «Feedback geben» (Spec 006). speichern(schluessel, dokument, von) bekommt das fertige Dokument
 *   und die Kennung des Formulars, verwerfen(schluessel) kommt nach «Verwerfen» in der Nachfrage.
 *   diktat ist der Verteiler aus diktat.js für «Notiz sprechen», touch() sagt, ob das Gerät Touch hat.
 *   kartenHolen liest die Kartenbilder aus «karten» (Spec 007, 7-5). Ohne steht die Linie allein.
 *   holenNochmals holt nach «Nochmals versuchen» unter der Woche sofort neue Trainings (Spec 008).
 * @returns {{ planSetzen: (stand: object) => void, heuteSetzen: (iso: string) => void,
 *   rueckmeldungenSetzen: (stand: object) => void, gespeichertMelden: (meldung: object) => void,
 *   speicherMelden: (meldung: object) => void, auswertungenSetzen: (stand: object) => void,
 *   auswertungDazu: (eintrag: { schluessel: string, daten: object }) => void,
 *   holenMelden: (stand: object) => void, coachMelden: (meldung: object) => void }}
 *   holenMelden und coachMelden bekommen die Meldungen aus holen.js (Spec 008, Abschnitt 6).
 *   planSetzen bekommt den Zustand vom Lader. Mit «hintergrund: true» (stilles Neuladen)
 *   bleiben auch offene Schritte offen. Gewählter Tag, «Kurs fällt aus?» und Fokus bleiben immer,
 *   solange es sie im Neubau noch gibt. heuteSetzen wechselt auf einen neuen Tag.
 *   rueckmeldungenSetzen bekommt den Stand der Rückmeldungen ({ zustand: 'laden' | 'fehler' } oder
 *   { zustand: 'da', daten }), gespeichertMelden ein gespeichertes Dokument ({ schluessel, dokument }).
 *   speicherMelden bekommt jede Meldung des Speicherers aus rueckmeldungspeicher.js.
 *   Ist ein Formular offen, merken sich planSetzen und heuteSetzen den neuen Stand nur. Gebaut wird
 *   erst, wenn es gespeichert oder geschlossen ist. Bei rueckmeldungenSetzen bleibt es stehen.
 */
export function startseiteErstellen(dokument, heuteStart, kopf, {
  nochmals = () => {}, feedback = null, kartenHolen = null, holenNochmals = () => {},
} = {}) {
  let heuteIso = heuteStart;
  let stand = { zustand: 'laden' };
  let wochenplan = wochenplanAus(stand, heuteIso);
  // «Kurs fällt aus?» gilt nur, bis die Seite geschlossen wird. Gespeichert wird nichts.
  const gewaehlt = new Set();
  let gewaehlterTag = heuteIso;
  // Nach «Nochmals versuchen» folgt der Fokus dem Laden, bis eine Antwort da ist.
  let fokusFolgen = false;
  // Ging der Fokus beim Neubau verloren, während der Plan lädt (zum Beispiel neue Woche):
  // das Element, das ihn hatte. Mit der Antwort bekommt er genau einmal ein neues Ziel.
  let fokusOffen = null;
  let knoepfe = [];
  // Rückmeldungen und das offene Formular (immer nur eins): { schluessel, kennung, element, platziert, … }
  let rueckmeldungStand = { zustand: 'laden' };
  let formular = null;
  // Was nach «Verwerfen» passieren soll, solange «Eingaben verwerfen?» steht: { tun, block }
  let wunsch = null;
  // Selbst gespeicherte Dokumente: Schlüssel → Dokument (siehe eigeneDarueber)
  const eigene = new Map();
  // Ein offenes Formular geht nie verloren (Spec 006, Abschnitt 4): Neuer Plan und neuer Tag
  // werden nur gemerkt und erst gebaut, wenn das Formular zu ist (siehe nachholen).
  // «tagWartet»: der neue Tag, noch nicht angezeigt. «wartetOffen»: alle gemerkten Stände kamen
  // vom stillen Neuladen, dann bleiben offene Schritte offen.
  let neubauWartet = false;
  let tagWartet = null;
  let wartetOffen = true;
  // Auswertungen (Spec 007): Stand wie bei den Rückmeldungen. Kommt ein neuer Stand, während das
  // Formular oder das Training offen ist, wartet er in «auswertungWartet», bis beides zu ist.
  // «auswertungenOffen»: Schlüssel der aufgeklappten Auswertungen.
  let auswertungStand = { zustand: 'laden' };
  let auswertungWartet = null;
  const auswertungenOffen = new Set();
  // Selbst geholte Auswertungen (Spec 008): Schlüssel → Dokument (siehe auswertungenDarueber)
  const eigeneAuswertungen = new Map();
  // Kartenbilder (Spec 007, 7-5): erst gelesen, wenn eine Auswertung mit Strecke aufgeht, dann für
  // die ganze Seite gemerkt. Nach einem Fehler erst beim nächsten Aufklappen wieder, nie in einer
  // Schleife. «kartenGezeigt»: offene Karten, die beim Eintreffen an Ort und Stelle neu zeichnen.
  let kartenGeprueft = null;
  let kartenLaedt = false;
  let kartenVersuchen = true;
  const kartenGezeigt = new Set();
  // Spec 008: Text vom Coach in Arbeit («schreibt») und ohne Text, bis die Auswertung zugeklappt
  // wird («ohneText»). Schlüssel wie bei auswertungenOffen: «<datum>_<id>».
  const coachSchreibt = new Set();
  const coachOhneText = new Set();
  // Nach «Nochmals versuchen» folgt der Fokus der Statuszeile, bis eine Antwort da ist
  let holenFokusFolgen = false;
  const zeile = dokument.getElementById('tageszeile');
  const status = dokument.getElementById('holen-status');
  const woche = dokument.getElementById('woche');
  const bereich = dokument.getElementById('training');

  function wocheBauen() {
    knoepfe = wocheBerechnen(heuteIso).map((tag) => {
      const knopf = tagKnopf(dokument, tag, tagWort(wochenplan.einheiten, tag.iso), OFFEN[wochenplan.zustand]);
      // Am Datum, nicht am Wochentag: So steht der Fokus nie auf einem Knopf, der nur gleich heisst.
      knopf.setAttribute('data-fokus', `tag:${tag.iso}`);
      knopf.setAttribute('aria-pressed', String(tag.iso === gewaehlterTag));
      knopf.addEventListener('click', () => waehlen(tag.iso));
      return { iso: tag.iso, knopf };
    });
    woche.replaceChildren(...knoepfe.map((k) => k.knopf));
  }

  // Training und Ansage neu bauen. «offen»: Schritte bleiben aufgeklappt.
  function zeigen(offen) {
    if (formular === null) wunsch = null;
    // Der Neubau ersetzt alle Karten, die neuen melden sich selbst
    kartenGezeigt.clear();
    // Ein wartender Stand der Auswertungen gilt, sobald Formular und Training zu sind
    if (auswertungWartet !== null && formular === null && !offen) {
      auswertungStand = auswertungWartet;
      auswertungWartet = null;
    }
    zeile.textContent = ANSAGE[wochenplan.zustand]
      ?? tageszeileBestimmen(wochenplan.einheiten, gewaehlterTag, heuteIso, gewaehlt);
    if (formular) formular.platziert = false;
    // Vorschlag und Hinweis rechnen nur mit geladenen Rückmeldungen (Spec 006, Abschnitte 2 bis 4)
    const liste = rueckmeldungStand.zustand === 'da' ? rueckmeldungenOrdnen(rueckmeldungStand.daten) : null;
    trainingZeigen(dokument, bereich, wochenplan, gewaehlterTag, heuteIso, {
      liste,
      gewichteFehler: rueckmeldungStand.zustand === 'fehler',
      schmerzHinweis: liste ? schmerzHinweisBestimmen(liste, heuteIso) : null,
      gewaehlt,
      offen,
      umschalten,
      nochmals: nochmalsVersuchen,
      feedback: feedback ? feedbackTeile : null,
      formularOffen: () => formular?.platziert === true,
      trainingSchliessen,
      trainingZu,
      auswertung: auswertungTeil,
      auswertungStand,
    });
    // Gibt es die Einheit des Formulars nicht mehr, ist es zu
    if (formular && !formular.platziert) formularWeg();
    else formular?.hoeheAnpassen();
  }

  /**
   * Das Formular ist zu, auf welchem Weg auch immer: Zuhören aus (Spec 006, Abschnitt 5), späte
   * Worte und ein angefangenes Speichern ändern danach nichts mehr. Nie läuft ein Mikrofon weiter.
   */
  function formularWeg() {
    const alt = formular;
    formular = null;
    alt?.beenden?.();
  }

  const schritteOffen = () => dokument.getElementById('schritte')?.hidden === false;

  /**
   * Training neu zeigen. Fällt dabei die Einheit des Formulars weg, während ein Neubau wartet,
   * wird er gleich danach nachgeholt. Den Fokus setzt der Aufrufer erst danach.
   */
  function bauen(offen) {
    zeigen(offen);
    if (formular === null && neubauWartet) nachholen(offen);
  }

  /**
   * Woche und Training aus «stand» bauen, ohne dass ein Fehler nach aussen geht: Wirft der Bau,
   * gilt der Plan als unlesbar. Wirft auch das, bleibt es bei der Zeile in der Konsole.
   * Nie Inhalte in die Konsole. So läuft zum Beispiel der Speicherer nach «gespeichert» weiter.
   */
  function sicherNeuBauen(offen) {
    try {
      neuBauen(offen);
      return;
    } catch {
      console.error('CanDo: Plan lässt sich nicht anzeigen');
    }
    stand = { zustand: 'unlesbar' };
    try {
      neuBauen(false);
    } catch {
      console.error('CanDo: Plan lässt sich nicht anzeigen');
    }
  }

  /**
   * Gemerkten Tag und Stand anzeigen. Der gewählte Tag bleibt, wenn er in der Woche des neuen
   * Tags liegt (so findet der Fokus «Feedback ändern»), sonst gilt der neue Tag.
   * «offen»: Schritte bleiben offen, wenn alle gemerkten Stände vom stillen Neuladen kamen.
   */
  function nachholen(offen) {
    const tag = tagWartet;
    const schritteBleiben = offen && wartetOffen;
    // Zuerst zurücksetzen, damit nie doppelt gebaut wird
    neubauWartet = false;
    tagWartet = null;
    wartetOffen = true;
    fokusOffen = null;
    if (tag !== null) {
      heuteIso = tag;
      if (montagVon(gewaehlterTag) !== montagVon(heuteIso)) gewaehlterTag = heuteIso;
      dokument.getElementById('datum').textContent = datumLang(heuteIso);
    }
    sicherNeuBauen(schritteBleiben);
  }

  /** Formular zu. Wartet ein Neubau, kommt er jetzt, sonst wird nur das Training neu gezeigt. */
  function formularSchliessen(offen) {
    formularWeg();
    wunsch = null;
    if (neubauWartet) nachholen(offen);
    else zeigen(offen);
  }

  /** Fokus auf das Bedienelement mit dieser Kennung, sonst auf die erste Zeile im Training. */
  function fokusNach(kennung) {
    const ziel = fokusSuchen(bereich, kennung);
    if (ziel && !ziel.closest?.('[hidden]')) ziel.focus();
    else ersteZeileFokussieren();
  }

  /** Formular zu, neu bauen und den Fokus auf «Feedback geben» bzw. «Feedback ändern» dieser Einheit. */
  function zuFeedbackKnopf(schluessel) {
    formularSchliessen(schritteOffen());
    fokusNach(`feedback:${schluessel}`);
  }

  /**
   * Formular zu (ein wartender Neubau kommt dabei), dann das Formular dieser Einheit mit den
   * aktuellen Daten öffnen. Gesperrt bekommt der Knopf den Fokus, fehlt er, die erste Zeile.
   */
  function neuOeffnen(schluessel) {
    formularSchliessen(schritteOffen());
    const aktuell = fokusSuchen(bereich, `feedback:${schluessel}`);
    if (aktuell && aktuell.getAttribute('aria-disabled') !== 'true') aktuell.click();
    else fokusNach(`feedback:${schluessel}`);
  }

  function formularOeffnen(einheit, knopf, anzeige) {
    // Ein anderes Formular ist offen: bei Eingaben zuerst «Eingaben verwerfen?» in jenem
    if (formular !== null) {
      nachFrage({ block: 'center', tun: () => neuOeffnen(knopf.schluessel) });
      return;
    }
    // Wartet ein Neubau, stammt der Knopf aus der alten Ansicht: erst neu bauen, dann öffnen
    if (neubauWartet) {
      neuOeffnen(knopf.schluessel);
      return;
    }
    // Jedes geöffnete Formular hat eine eigene Kennung. Meldungen des Speicherers für ein früheres
    // (zum Beispiel verworfenes) Formular derselben Einheit ändern dieses nicht.
    const kennung = {};
    const neu = formularErstellen(dokument, {
      einheit,
      knopf,
      gewaehlt: anzeige.stattTitel !== null,
      liste: rueckmeldungStand.zustand === 'da' ? rueckmeldungenOrdnen(rueckmeldungStand.daten) : [],
      jetzt: feedback.jetzt,
      fenster: feedback.fenster ?? null,
      // «Notiz sprechen» (Spec 006, Abschnitt 5): Verteiler der Seite, Touch beim Öffnen gefragt
      diktat: feedback.diktat ?? null,
      touch: feedback.touch?.() === true,
      speichern: (schluessel, dokumentNeu) => feedback.speichern(schluessel, dokumentNeu, kennung),
      abbrechen: () => nachFrage({ block: 'nearest', tun: () => zuFeedbackKnopf(knopf.schluessel) }),
      verwerfen: () => verwerfen(knopf.schluessel),
    });
    formular = { schluessel: knopf.schluessel, kennung, platziert: false, ...neu };
    zeigen(schritteOffen());
    formular?.fokussieren();
  }

  /**
   * Knopf «Feedback geben» und das offene Formular einer Einheit, oder null ohne Knopf.
   * Gesperrt (laden, Ladefehler, zu neues schema) steht er grau mit Grund da.
   */
  function feedbackTeile({ anzeige, einheit, doppelt, tagIso, mehrere }) {
    const knopf = feedbackKnopfBestimmen({ einheit, tagIso, heuteIso, doppelt, stand: rueckmeldungStand });
    if (knopf === null) return null;
    const erledigt = erledigtBestimmen(knopf.bestehend);
    // Das offene Formular ersetzt den Knopf, nach «Abbrechen» ist er wieder da. Es bleibt auch,
    // wenn der Knopf inzwischen gesperrt wäre: Ein offenes Formular geht nie verloren.
    if (formular?.schluessel === knopf.schluessel) {
      formular.platziert = true;
      return { erledigt, teile: [formular.element] };
    }
    if (knopf.gesperrt !== null) {
      return { erledigt: null, teile: gesperrtTeile(dokument, knopf, { mitTitel: mehrere ? anzeige.titel : '' }) };
    }
    const element = feedbackKnopfElement(dokument, knopf, { mitTitel: mehrere ? anzeige.titel : '' });
    element.addEventListener('click', () => formularOeffnen(einheit, knopf, anzeige));
    return { erledigt, teile: [element] };
  }

  /**
   * Auswertung einer Einheit (Spec 007) oder null, wenn es keine gibt (dann bleibt alles wie in Spec 006).
   * «geplant waren …» rechnet mit der gespeicherten Rückmeldung, solange sie da ist.
   */
  function auswertungTeil({ anzeige, einheit, doppelt, tagIso }) {
    const gefunden = auswertungFuerEinheit({ einheit, tagIso, heuteIso, doppelt, stand: auswertungStand });
    if (gefunden === null) return null;
    const bestehend = feedbackKnopfBestimmen({ einheit, tagIso, heuteIso, doppelt, stand: rueckmeldungStand })?.bestehend ?? null;
    const schluessel = `${tagIso}_${gefunden.einheitId}`;
    return {
      anzeige: auswertungAnzeigeBestimmen({
        auswertung: gefunden,
        einheit: { titel: anzeige.titel, dauerMin: einheit.dauerMin, ausweich: einheit.ausweich },
        bestehend,
      }),
      kennung: `auswertung-${schluessel}`,
      offen: auswertungenOffen.has(schluessel),
      zurueck: formular !== null,
      umschalten: () => auswertungUmschalten(schluessel),
      coachWartet: coachWartetBestimmen(schluessel),
      karten: kartenGeprueft,
      karteGezeigt: (karte) => {
        kartenGezeigt.add(karte);
        kartenLaden();
      },
    };
  }

  /** «schreibt» oder «ohne-text», solange der Text vom Coach fehlt, sonst null (Spec 008, Abschnitt 6). */
  function coachWartetBestimmen(schluessel) {
    if (coachSchreibt.has(schluessel)) return 'schreibt';
    return coachOhneText.has(schluessel) ? 'ohne-text' : null;
  }

  /** Zugeklappt: Kam kein Text, ist «Dein Coach» beim nächsten Aufklappen weg. */
  function auswertungZu(schluessel) {
    auswertungenOffen.delete(schluessel);
    coachOhneText.delete(schluessel);
  }

  /**
   * Liest «karten» einmal, wenn eine Karte offen ist. Ohne kartenHolen (zum Beispiel in Tests ohne
   * Bilder) bleibt die Linie allein. Ein Fehler bleibt still: Die Linie steht auf ruhiger Fläche.
   */
  function kartenLaden() {
    if (kartenGeprueft !== null || kartenLaedt || !kartenVersuchen || typeof kartenHolen !== 'function') return;
    kartenLaedt = true;
    Promise.resolve()
      .then(() => kartenHolen())
      .then((eintraege) => {
        kartenGeprueft = kartenPruefen(eintraege);
        for (const karte of kartenGezeigt) karte.kartenSetzen(kartenGeprueft);
      }, () => {
        kartenVersuchen = false;
      })
      .finally(() => {
        kartenLaedt = false;
      });
  }

  /**
   * «Auswertung ansehen» und «Auswertung schliessen». Der Fokus bleibt auf dem Knopf, nichts scrollt.
   * Ist das Formular dieser Einheit offen, gilt beim Schliessen dieselbe Regel wie bei «Training
   * schliessen» (Spec 006): bei geänderten Eingaben zuerst «Eingaben verwerfen?», danach ist es zu.
   */
  function auswertungUmschalten(schluessel) {
    const fokus = `auswertung:auswertung-${schluessel}`;
    const jetzt = () => {
      zeigen(schritteOffen());
      fokusNach(fokus);
    };
    if (!auswertungenOffen.has(schluessel)) {
      auswertungenOffen.add(schluessel);
      // Nach einem Fehler beim Lesen der Kartenbilder: beim Aufklappen nochmals versuchen
      kartenVersuchen = true;
      jetzt();
      return;
    }
    if (formular !== null && formular.schluessel === `rueckmeldung/${schluessel}`) {
      nachFrage({
        block: 'center',
        tun: () => {
          auswertungZu(schluessel);
          formularSchliessen(schritteOffen());
          fokusNach(fokus);
        },
      });
      return;
    }
    auswertungZu(schluessel);
    jetzt();
  }

  /**
   * Wunsch, der das offene Formular schliesst: Gingen dabei Eingaben verloren, steht zuerst
   * «Eingaben verwerfen?» im Formular, und der Wunsch wartet. Sonst gleich ausführen.
   * Solange die Frage steht, bleibt alles, wie es ist, auch ein wartender Neubau. Kommt ein
   * weiterer Wunsch, während die Frage steht, gilt nur der neueste (Fokus wieder auf die Frage).
   */
  function nachFrage(neuerWunsch) {
    if (formular?.nachfrageNoetig()) {
      wunsch = neuerWunsch;
      formular.fragen({ block: neuerWunsch.block });
      return;
    }
    neuerWunsch.tun();
  }

  /** «Verwerfen»: wartender Stand im Speicherer weg, dann den gemerkten Wunsch ausführen. */
  function verwerfen(schluessel) {
    feedback.verwerfen?.(schluessel);
    const gemerkt = wunsch;
    wunsch = null;
    if (gemerkt) gemerkt.tun();
    else zuFeedbackKnopf(schluessel);
  }

  /**
   * «Training schliessen» bei offenem Formular: beides zu, bei Eingaben erst nach «Verwerfen».
   * true, wenn ein Formular offen war (dann klappt der Knopf selbst nichts zu).
   */
  function trainingSchliessen() {
    if (formular === null) return false;
    nachFrage({
      block: 'center',
      tun: () => {
        formularSchliessen(false);
        fokusNach('training');
      },
    });
    return true;
  }

  /** Fokus auf das erste Element im Trainingsbereich, zum Beispiel «Heute» oder «Plan wird geladen». */
  function ersteZeileFokussieren() {
    const erste = bereich.children[0];
    if (!erste) return;
    erste.setAttribute('tabindex', '-1');
    erste.focus();
  }

  /** Nach einer Antwort: bei «Plan nicht geladen» auf «Nochmals versuchen», sonst auf die erste Zeile. */
  function antwortFokussieren(zustand) {
    if (zustand === 'fehler') fokusSuchen(bereich, 'nochmals')?.focus();
    else ersteZeileFokussieren();
  }

  /**
   * Wo der Fokus vor einem Neubau liegt: { element, kennung } oder null, wenn er nicht
   * in Woche oder Training liegt. «kennung» ist leer, wenn das Element kein «data-fokus» hat.
   */
  function fokusMerken() {
    const aktiv = dokument.activeElement;
    if (!aktiv || !(woche.contains(aktiv) || bereich.contains(aktiv))) return null;
    return { element: aktiv, kennung: aktiv.getAttribute('data-fokus') ?? '' };
  }

  /**
   * Fokus nach dem Neubau auf dasselbe Bedienelement. Gibt es das nicht mehr oder ist es versteckt:
   * auf die erste Zeile im Training. Lädt der Plan gerade, wartet der Fokus auf die Antwort,
   * damit er nicht zweimal springt («Plan wird geladen», dann der Plan).
   */
  function fokusZurueck(gemerkt) {
    if (gemerkt === null) return;
    // Steht das Element nach dem Neubau wieder da (zum Beispiel im offenen Formular), behält es den Fokus
    if (bereich.contains(gemerkt.element) && !gemerkt.element.closest?.('[hidden]')) {
      gemerkt.element.focus();
      return;
    }
    const ziel = gemerkt.kennung ? fokusSuchen(woche, gemerkt.kennung) ?? fokusSuchen(bereich, gemerkt.kennung) : null;
    if (ziel && !ziel.closest?.('[hidden]')) ziel.focus();
    else if (wochenplan.zustand === 'laden') fokusOffen = gemerkt.element;
    else ersteZeileFokussieren();
  }

  /** Woche und Training aus «stand» neu bauen. «offen»: Schritte bleiben aufgeklappt. */
  function neuBauen(offen) {
    wochenplan = wochenplanAus(stand, heuteIso);
    // Die Wahl «Kurs fällt aus?» bleibt nur für Einheiten, die noch ein Ausweichtraining haben.
    const moeglich = ausweichSchluessel(wochenplan.einheiten, heuteIso);
    for (const schluessel of [...gewaehlt]) if (!moeglich.has(schluessel)) gewaehlt.delete(schluessel);
    wocheBauen();
    zeigen(offen);
  }

  function nochmalsVersuchen() {
    fokusFolgen = true;
    fokusOffen = null;
    nochmals();
  }

  // Kurs ↔ Ausweichtraining. Kopfbereich und Tagesknöpfe bleiben, wie sie sind (Kriterium 7).
  // Bei offenem Formular mit Eingaben zuerst «Eingaben verwerfen?»; die Wahl ändert sich erst danach.
  function umschalten(schluessel) {
    if (formular !== null) {
      nachFrage({ block: 'center', tun: () => umschaltenJetzt(schluessel) });
      return;
    }
    umschaltenJetzt(schluessel);
  }

  function umschaltenJetzt(schluessel) {
    if (gewaehlt.has(schluessel)) gewaehlt.delete(schluessel);
    else gewaehlt.add(schluessel);
    // Das Formular gilt für Kurs oder Ausweichtraining, nicht für beide. Ein wartender Neubau
    // kommt nach der neuen Wahl (neuBauen lässt sie nur, wenn es das Ausweichtraining noch gibt).
    formularSchliessen(schritteOffen());
    fokusNach(`ausweich:${schluessel}`);
  }

  // Nur Woche und Training ändern sich, der Kopfbereich bleibt auf heute.
  // Bei offenem Formular: Der schon gewählte Tag ändert nichts (eigene Auslegung). Ein anderer Tag
  // fragt bei Eingaben zuerst «Eingaben verwerfen?»; bis dahin bleibt der alte Tag gewählt.
  function waehlen(iso) {
    if (formular !== null) {
      if (iso === gewaehlterTag) return;
      nachFrage({ block: 'center', tun: () => tagZeigen(iso, true) });
      return;
    }
    tagZeigen(iso, false);
  }

  /**
   * Tag anzeigen. «ausFrage»: Der Fokus lag im Formular (zum Beispiel auf «Verwerfen»), er geht auf
   * den Tag. Wartet ein Neubau, werden die Tagesknöpfe neu gebaut: Der Fokus sucht denselben Tag,
   * sonst die erste Zeile. In einer neuen Woche ohne diesen Tag gilt heute (siehe nachholen).
   */
  function tagZeigen(iso, ausFrage) {
    for (const { iso: tagIso, knopf } of knoepfe) knopf.setAttribute('aria-pressed', String(tagIso === iso));
    gewaehlterTag = iso;
    // Wie die Schritte sind Auswertungen nach dem Wechsel des Tags zu
    auswertungenOffen.clear();
    coachOhneText.clear();
    const gemerkt = ausFrage ? { element: dokument.activeElement, kennung: `tag:${iso}` } : fokusMerken();
    if (neubauWartet) {
      formularSchliessen(false);
      fokusZurueck(gemerkt);
      return;
    }
    formularWeg();
    wunsch = null;
    zeigen(false);
    if (ausFrage) fokusZurueck(gemerkt);
  }

  function planSetzen(neu) {
    // Offenes Formular: nur merken, gebaut wird beim Schliessen
    if (formular !== null) {
      stand = neu;
      neubauWartet = true;
      wartetOffen &&= neu?.hintergrund === true;
      return;
    }
    const gemerkt = fokusMerken();
    const offen = neu.hintergrund === true && dokument.getElementById('schritte')?.hidden === false;
    stand = neu;
    neuBauen(offen);
    if (fokusFolgen) {
      if (neu.zustand === 'fehler') antwortFokussieren('fehler');
      else ersteZeileFokussieren();
      if (neu.zustand !== 'laden') fokusFolgen = false;
      return;
    }
    // Wartet der Fokus auf diese Antwort, und hat ihn inzwischen nichts anderes bekommen?
    if (fokusOffen !== null && gemerkt === null) {
      const aktiv = dokument.activeElement;
      if (aktiv !== fokusOffen && aktiv !== null && aktiv !== dokument.body) fokusOffen = null;
      else if (neu.zustand !== 'laden') {
        fokusOffen = null;
        antwortFokussieren(neu.zustand);
      }
      return;
    }
    fokusOffen = null;
    fokusZurueck(gemerkt);
  }

  // Neuer Tag (zum Beispiel nach Mitternacht): Datum, Woche und Training auf den neuen Tag.
  // In einer neuen Woche gilt der alte Plan nicht mehr: Dann steht «Plan wird geladen».
  // Offenes Formular: Der neue Tag wird nur gemerkt. In einer neuen Woche gilt der Stand trotzdem
  // sofort als «laden», damit die folgende Antwort des Laders ihn ersetzt und nichts sie überschreibt.
  function heuteSetzen(iso) {
    if (formular !== null) {
      const bisher = tagWartet ?? heuteIso;
      if (iso === bisher) return;
      if (montagVon(iso) !== montagVon(bisher)) auswertungenZuruecksetzen();
      if (montagVon(iso) !== montagVon(bisher)) stand = { zustand: 'laden' };
      tagWartet = iso;
      neubauWartet = true;
      wartetOffen = false;
      return;
    }
    if (iso === heuteIso) return;
    const gemerkt = fokusMerken();
    if (montagVon(iso) !== montagVon(heuteIso)) auswertungenZuruecksetzen();
    if (montagVon(iso) !== montagVon(heuteIso)) stand = { zustand: 'laden' };
    heuteIso = iso;
    gewaehlterTag = iso;
    auswertungenOffen.clear();
    coachOhneText.clear();
    dokument.getElementById('datum').textContent = datumLang(iso);
    neuBauen(false);
    fokusZurueck(gemerkt);
  }

  /**
   * Selbst gespeicherte Dokumente liegen über jedem neuen Stand, bis eine Antwort sie mit
   * gleichem oder neuerem «gespeichert» enthält. So deckt eine ältere Antwort des Laders ein
   * gerade gespeichertes Feedback nicht zu (sonst stünde wieder «Feedback geben» da).
   */
  function eigeneDarueber(neu) {
    if (neu?.zustand !== 'da') return neu;
    const daten = Array.isArray(neu.daten) ? [...neu.daten] : [];
    for (const [schluessel, eigenes] of [...eigene]) {
      const geladen = daten.find((e) => e?.schluessel === schluessel)?.daten;
      const zeit = (d) => (typeof d?.gespeichert === 'string' ? d.gespeichert : '');
      if (geladen !== undefined && zeit(geladen) >= zeit(eigenes)) {
        eigene.delete(schluessel);
        continue;
      }
      const ohne = daten.filter((e) => e?.schluessel !== schluessel);
      daten.length = 0;
      daten.push(...ohne, { schluessel, daten: eigenes });
    }
    return { ...neu, daten };
  }

  function rueckmeldungenSetzen(neu) {
    // Derselbe Zustand ohne Daten (zum Beispiel wieder ein Ladefehler): nichts neu bauen
    if (neu?.zustand !== 'da' && neu?.zustand === rueckmeldungStand.zustand) return;
    const gemerkt = fokusMerken();
    rueckmeldungStand = eigeneDarueber(neu);
    bauen(schritteOffen());
    fokusZurueck(gemerkt);
  }

  /**
   * Stand der Auswertungen (Spec 007, Abschnitt 4): { zustand: 'laden' | 'fehler' } oder
   * { zustand: 'da', daten }. Ist das Formular oder das Training offen, wird er nur gemerkt und gilt
   * erst nach dem Schliessen (siehe zeigen). Sonst wechselt die Einheit gleich, ohne dass der Fokus
   * verloren geht. Derselbe Zustand ohne Daten (zum Beispiel wieder ein Ladefehler) baut nichts neu.
   */
  function auswertungenSetzen(roh) {
    const neu = auswertungenDarueber(roh);
    const bisher = auswertungWartet ?? auswertungStand;
    if (neu?.zustand !== 'da' && neu?.zustand === bisher.zustand) return;
    if (formular !== null || schritteOffen()) {
      auswertungWartet = neu;
      return;
    }
    const gemerkt = fokusMerken();
    auswertungStand = neu;
    auswertungWartet = null;
    bauen(false);
    fokusZurueck(gemerkt);
  }

  /**
   * Selbst geholte Auswertungen (Spec 008) liegen über jedem neuen Stand, bis eine Antwort sie mit
   * gleichem oder weiterem `coachStand` enthält. So deckt eine ältere Antwort des Laders eine gerade
   * gespeicherte Auswertung nicht zu. Ohne `coachStand` (von Hand eingetragen) gilt das Geladene.
   */
  function auswertungenDarueber(neu) {
    if (neu?.zustand !== 'da' || eigeneAuswertungen.size === 0) return neu;
    const daten = Array.isArray(neu.daten) ? [...neu.daten] : [];
    const rang = (d) => (d?.coachStand === 'offen' ? 0 : 1);
    for (const [schluessel, eigenes] of [...eigeneAuswertungen]) {
      const geladen = daten.filter((e) => e?.schluessel === schluessel).at(-1);
      if (geladen !== undefined && rang(geladen.daten) >= rang(eigenes)) {
        eigeneAuswertungen.delete(schluessel);
        continue;
      }
      const ohne = daten.filter((e) => e?.schluessel !== schluessel);
      daten.length = 0;
      daten.push(...ohne, { schluessel, daten: eigenes });
    }
    return { ...neu, daten };
  }

  /**
   * Eine Auswertung ist neu gespeichert (Spec 008): { schluessel, daten }. Sie erscheint nach den Regeln
   * aus Spec 007: Ist das Formular oder das Training offen, wartet sie, der Fokus bleibt, nichts scrollt.
   * Solange die Auswertungen nicht geladen sind, wird sie nur gemerkt.
   */
  function auswertungDazu(eintrag) {
    if (!istObjekt(eintrag) || typeof eintrag.schluessel !== 'string' || !istObjekt(eintrag.daten)) return;
    eigeneAuswertungen.set(eintrag.schluessel, eintrag.daten);
    const bisher = auswertungWartet ?? auswertungStand;
    if (bisher.zustand === 'da') auswertungenSetzen(bisher);
  }

  /**
   * Stand des Holens (Spec 008, Abschnitt 6): { zustand: 'holt' | 'still' | 'fehler', grund }. Er steht
   * in der Zeile unter der Woche, für alle Tage gleich. Die Zeile ist immer da und 32 px hoch, nichts
   * springt; nur der Fehlerkasten macht sie höher. Den Fokus nimmt sie nur nach «Nochmals versuchen»:
   * Dann geht er auf die Zeile und, kommt wieder ein Fehler mit Knopf, auf den neuen Knopf.
   */
  function holenMelden(stand) {
    if (!status) return;
    const aktiv = dokument.activeElement;
    const folgen = holenFokusFolgen && (aktiv === status || status.contains(aktiv) || aktiv === null || aktiv === dokument.body);
    const neu = holenStatusBauen(dokument, stand, holenNochmalsVersuchen);
    status.classList.toggle('holen-status--fehler', neu.fehler);
    status.replaceChildren(...neu.teile);
    if (!folgen) {
      holenFokusFolgen = false;
      return;
    }
    if (neu.knopf) neu.knopf.focus();
    else status.focus();
    if (stand?.zustand !== 'holt') holenFokusFolgen = false;
  }

  /** «Nochmals versuchen» unter der Woche: Fokus auf die Zeile, damit er nicht verloren geht, dann holen. */
  function holenNochmalsVersuchen() {
    holenFokusFolgen = true;
    status.focus();
    holenNochmals();
  }

  /**
   * Text vom Coach (Spec 008, Abschnitt 6): { schluessel: «auswertung/<datum>_<id>», zustand:
   * 'schreibt' | 'fertig' | 'ohne-text' }. Gebaut wird nur, wenn diese Auswertung offen ist und weder
   * Formular noch Training offen sind (wie in Spec 007). Der Fokus bleibt, nichts scrollt.
   */
  function coachMelden(meldung) {
    const treffer = typeof meldung?.schluessel === 'string' ? /^auswertung\/(.+)$/.exec(meldung.schluessel) : null;
    if (treffer === null) return;
    const schluessel = treffer[1];
    if (meldung.zustand === 'schreibt') {
      coachSchreibt.add(schluessel);
      coachOhneText.delete(schluessel);
    } else if (meldung.zustand === 'fertig' || meldung.zustand === 'ohne-text') {
      if (!coachSchreibt.delete(schluessel)) return;
      // Kam kein Text, bleibt der Teil in der offenen Auswertung bis zum Zuklappen stehen
      if (meldung.zustand === 'ohne-text' && auswertungenOffen.has(schluessel)) coachOhneText.add(schluessel);
    } else {
      return;
    }
    if (!auswertungenOffen.has(schluessel) || formular !== null || schritteOffen()) return;
    const gemerkt = fokusMerken();
    bauen(false);
    fokusZurueck(gemerkt);
  }

  /** Neue Woche: Die Auswertungen der alten Woche (auch ein alter Ladefehler) gelten nicht mehr. */
  function auswertungenZuruecksetzen() {
    auswertungStand = { zustand: 'laden' };
    auswertungWartet = null;
  }

  /** «Training schliessen»: Wartet ein Stand der Auswertungen, kommt er jetzt, der Fokus bleibt auf dem Knopf. */
  function trainingZu() {
    if (auswertungWartet === null || formular !== null) return;
    zeigen(false);
    fokusNach('training');
  }

  /**
   * true, wenn die Meldung des Speicherers zum offenen Formular gehört: gleiche Einheit und, wenn
   * die Meldung eine Kennung («von») hat, dasselbe Formular. Ohne Kennung zählt nur die Einheit.
   */
  const meldungFuersFormular = (meldung) => formular !== null && formular.schluessel === meldung?.schluessel
    && (meldung.von === undefined || meldung.von === formular.kennung);

  // Ein Dokument ist gespeichert: Es kommt sofort in den Stand. Gehört das offene Formular dazu
  // und hat es dieselben Eingaben, klappt es zu, und der Fokus geht auf «Feedback ändern».
  // Steht gerade «Eingaben verwerfen?», wird stattdessen der gemerkte Wunsch ausgeführt.
  // Hat Can seither etwas geändert, bleibt es offen mit «Der frühere Stand ist gespeichert.»
  function gespeichertMelden(meldung) {
    const { schluessel, dokument: gespeichert } = meldung;
    eigene.set(schluessel, gespeichert);
    const meins = meldungFuersFormular(meldung);
    if (meins && formular.gleicheEingaben(gespeichert)) {
      rueckmeldungStand = eigeneDarueber(rueckmeldungStand);
      const gemerkt = formular.frageOffen() ? wunsch : null;
      if (gemerkt) {
        wunsch = null;
        gemerkt.tun();
      } else {
        zuFeedbackKnopf(schluessel);
      }
      return;
    }
    if (meins) formular.zustandSetzen('frueher', gespeichert);
    rueckmeldungenSetzen(rueckmeldungStand);
  }

  /**
   * Meldung vom Speicherer: { zustand: 'speichert' | 'fehler' | 'gespeichert', schluessel, dokument? }.
   * Sie gilt nur für das offene Formular ihrer Einheit (mit «von»: nur für das Formular mit dieser
   * Kennung, nie für ein später neu geöffnetes derselben Einheit). «gespeichert» kommt immer in den Stand,
   * auch ohne offenes Formular (zum Beispiel nach «Abbrechen» während des Speicherns).
   */
  function speicherMelden(meldung) {
    if (meldung?.zustand === 'gespeichert') {
      gespeichertMelden(meldung);
      return;
    }
    if (!meldungFuersFormular(meldung)) return;
    if (meldung.zustand === 'speichert' || meldung.zustand === 'fehler') formular.zustandSetzen(meldung.zustand);
  }

  kopfFuellen(dokument, kopf, heuteIso);
  wocheBauen();
  zeigen(false);
  return {
    planSetzen, heuteSetzen, rueckmeldungenSetzen, auswertungenSetzen, auswertungDazu, gespeichertMelden, speicherMelden,
    holenMelden, coachMelden,
  };
}

/**
 * Baut die Startseite mit Daten auf, die schon da sind (lokal, Tests, Screenshots).
 * Das heutige Datum wird übergeben, damit Tests und Screenshots ein festes Datum nutzen können.
 * @param {Document} dokument
 * @param {{ tagesform: object, plan: object | null, karten: object }} daten
 *   «plan» ist das Plan-Dokument der Woche, wie im Datenspeicher (Spec 004).
 * @param {string} heuteIso zum Beispiel «2026-12-31»
 * @param {{ feedback?: object }} [optionen] wie bei startseiteErstellen. Mit «feedback» gelten
 *   «daten.rueckmeldungen» als geladene Rückmeldungen ([{ schluessel, daten }]).
 *   «daten.kartenbilder» sind die erfundenen Kartenbilder wie in «karten» (Spec 007, 7-5).
 */
export function startseiteAufbauen(dokument, daten, heuteIso, { feedback = null, holenNochmals = () => {} } = {}) {
  const kartenHolen = async () => (Array.isArray(daten?.kartenbilder) ? daten.kartenbilder : []);
  const seite = startseiteErstellen(dokument, heuteIso, kopfBestimmen(daten?.tagesform), { feedback, kartenHolen, holenNochmals });
  kartenFuellen(dokument, daten?.karten, heuteIso);
  if (feedback) seite.rueckmeldungenSetzen({ zustand: 'da', daten: daten?.rueckmeldungen ?? [] });
  // Lokal und in Tests: die erfundenen Auswertungen (Spec 007), ohne sie eine leere Liste
  seite.auswertungenSetzen({ zustand: 'da', daten: Array.isArray(daten?.auswertungen) ? daten.auswertungen : [] });
  seite.planSetzen({ zustand: 'da', daten: daten?.plan ?? null });
  return seite;
}
