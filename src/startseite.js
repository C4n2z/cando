// Anzeige der Startseite. Alle Werte kommen mit textContent auf die Seite,
// nie als HTML. Gerechnet wird in datum.js, kopf.js, schritt.js und training.js.
import { datumLang, wocheBerechnen } from './datum.js';
import { KEINE_DATEN, kartenBestimmen, standardAuswahl } from './karten.js';
import { NBSP } from './format.js';
import { kopfBestimmen } from './kopf.js';
import { GEWICHT_UNBEKANNT, angabenTeilen, startgewichtSatz } from './schritt.js';
import {
  OHNE_PLAN_KURZ, OHNE_PLAN_TITEL, OHNE_SCHRITTE_SATZ, ZU_NEU_SATZ, ZU_NEU_TITEL, ZU_NEU_TUN,
  tagWort, tageszeileBestimmen, trainingBestimmen, wochenplanBestimmen,
} from './training.js';

/** Neues Element mit Klasse und Text. */
function element(dokument, tag, klasse, text) {
  const neu = dokument.createElement(tag);
  if (klasse) neu.className = klasse;
  if (text !== undefined) neu.textContent = text;
  return neu;
}

/** Kopfbereich: Datum, Ring und Empfehlung. Wird beim Tageswechsel nicht angefasst. */
function kopfFuellen(dokument, tagesform, heuteIso) {
  const kopf = kopfBestimmen(tagesform);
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
 */
function tagKnopf(dokument, tag, wort) {
  const knopf = element(dokument, 'button', 'tag');
  knopf.type = 'button';
  knopf.setAttribute('data-datum', tag.iso);
  if (tag.istHeute) knopf.setAttribute('aria-current', 'date');

  const vorlesen = `${tag.name}${tag.istHeute ? ', heute' : ''}, ${wort ?? 'kein Plan'}`;
  const kuerzel = element(dokument, 'span', 'tag-kuerzel', tag.kuerzel);
  const wortTeil = element(dokument, 'span', 'tag-wort', wort ?? '–');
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

/** Eine Einheit: Titel, darunter Dauer und (ausser heute) Zustand. */
function einheitBlock(dokument, einheit) {
  const block = element(dokument, 'div', 'einheit');
  const zeile = element(dokument, 'div', 'einheit-zeile');
  zeile.append(element(dokument, 'span', 'einheit-dauer', einheit.dauer));
  if (einheit.zustandWort) zeile.append(etikett(dokument, einheit));
  block.append(element(dokument, 'h3', 'training-titel', einheit.titel), zeile);
  return block;
}

/** Ruhiger Hinweis mit «i», zum Beispiel zum Startgewicht. Kein Knopf, nichts zum Antippen. */
const infoSatz = (dokument, text) => element(dokument, 'p', 'info', text);

/** Liste ohne sichtbare Nummern. role="list", damit Vorlesegeräte sie trotzdem als Liste erkennen. */
function liste(dokument, tag, klasse) {
  const neu = element(dokument, tag, klasse);
  neu.setAttribute('role', 'list');
  return neu;
}

/**
 * Eine grosse Angabe. Die mit « · » getrennten Stücke brechen nie innen um.
 * Der Punkt hängt am vorderen Stück: Wird es eng, endet die Zeile mit «·»
 * und das nächste Stück beginnt ohne Punkt in der neuen Zeile.
 */
function hauptAngabe(dokument, angabe) {
  const unbekannt = angabe.text === GEWICHT_UNBEKANNT;
  const zeile = element(dokument, 'p', unbekannt ? 'angabe-haupt angabe-haupt--leer' : 'angabe-haupt');
  const stuecke = angabe.text.split(' · ');
  stuecke.forEach((stueck, i) => {
    if (i > 0) zeile.append(' ');
    const letztes = i === stuecke.length - 1;
    zeile.append(element(dokument, 'span', 'angabe-stueck', letztes ? stueck : `${stueck}${NBSP}·`));
  });
  return zeile;
}

/**
 * Ein Schritt: Name, darunter gross das Wichtigste, ruhig der Rest, eingerückt die Teile.
 * «startgewicht»: hier steht einmal pro Einheit der Satz zum Startgewicht.
 */
function schrittElement(dokument, schritt, istTeil, startgewicht) {
  const punkt = element(dokument, 'li', istTeil ? 'schritt schritt--teil' : 'schritt');
  punkt.append(element(dokument, 'p', 'schritt-text', schritt.text));
  const { haupt, rest } = angabenTeilen(schritt.angaben);
  for (const angabe of haupt) punkt.append(hauptAngabe(dokument, angabe));
  for (const angabe of rest) punkt.append(element(dokument, 'p', 'angabe', angabe.text));
  if (schritt.teile.length > 0) {
    const teile = liste(dokument, 'ul', 'teile');
    for (const teil of schritt.teile) teile.append(schrittElement(dokument, teil, true, false));
    punkt.append(teile);
  }
  if (startgewicht) punkt.append(infoSatz(dokument, startgewichtSatz(schritt.startgewichtReserve)));
  return punkt;
}

/** Schritte einer Einheit. Der Satz zum Startgewicht steht beim ersten Schritt mit unbekanntem Gewicht. */
function schritteListe(dokument, schritte) {
  const ol = liste(dokument, 'ol', 'schritte-liste');
  let startgewichtOffen = true;
  for (const schritt of schritte) {
    const startgewicht = startgewichtOffen && schritt.gewichtUnbekannt;
    if (startgewicht) startgewichtOffen = false;
    ol.append(schrittElement(dokument, schritt, false, startgewicht));
  }
  return ol;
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

/** Aufklappbare Schritte. Bei mehreren Einheiten steht der Titel über ihren Schritten. */
function schritteBlock(dokument, einheiten) {
  const bereich = element(dokument, 'div', 'schritte');
  bereich.id = 'schritte';
  bereich.hidden = true;
  const mehrere = einheiten.length > 1;
  einheiten.forEach((einheit, i) => {
    const teil = element(dokument, 'div', 'schritte-einheit');
    if (mehrere) teil.append(element(dokument, 'h4', 'schritte-titel', einheit.titel));
    teil.append(einheit.schritte.length === 0
      ? infoSatz(dokument, OHNE_SCHRITTE_SATZ)
      : schritteListe(dokument, einheit.schritte));
    if (einheit.warum) teil.append(warumBlock(dokument, einheit.warum, `warum-${i + 1}`, mehrere ? einheit.titel : ''));
    bereich.append(teil);
  });
  return bereich;
}

/**
 * Trainingsbereich für einen Tag. Wird bei jedem Tageswechsel neu gebaut,
 * darum sind die Schritte danach wieder zugeklappt.
 */
function trainingZeigen(dokument, bereich, wochenplan, tagIso, heuteIso) {
  if (wochenplan.zustand === 'zu-neu') {
    bereich.replaceChildren(
      element(dokument, 'h3', 'training-titel', ZU_NEU_TITEL),
      element(dokument, 'p', 'training-satz', ZU_NEU_SATZ),
      element(dokument, 'p', 'training-satz', ZU_NEU_TUN),
    );
    return;
  }
  const training = trainingBestimmen(wochenplan.einheiten, tagIso, heuteIso);
  if (training.art === 'ohne-plan') {
    bereich.replaceChildren(
      element(dokument, 'h3', 'training-titel', OHNE_PLAN_TITEL),
      element(dokument, 'p', 'training-satz', OHNE_PLAN_KURZ),
    );
    return;
  }

  const teile = [element(dokument, 'p', 'training-tag', training.tag)];
  if (training.art === 'ruhetag') {
    teile.push(
      element(dokument, 'h3', 'training-titel', 'Ruhetag'),
      element(dokument, 'p', 'training-satz', 'Kein Training geplant.'),
    );
    bereich.replaceChildren(...teile);
    return;
  }

  // Hat keine Einheit Schritte oder «Warum?», gibt es keinen Knopf, der ins Leere führt.
  // Dann steht bei jeder Einheit direkt, was fehlt.
  const hatInhalt = training.einheiten.some((einheit) => einheit.schritte.length > 0 || einheit.warum);
  if (!hatInhalt) {
    // Der Satz gehört in den Block seiner Einheit, damit Abstand und Linie zwischen Einheiten greifen
    for (const einheit of training.einheiten) {
      const block = einheitBlock(dokument, einheit);
      block.append(infoSatz(dokument, OHNE_SCHRITTE_SATZ));
      teile.push(block);
    }
    bereich.replaceChildren(...teile);
    return;
  }

  teile.push(...training.einheiten.map((einheit) => einheitBlock(dokument, einheit)));
  const knopf = element(dokument, 'button', 'hauptknopf', 'Training ansehen');
  knopf.type = 'button';
  knopf.setAttribute('aria-expanded', 'false');
  knopf.setAttribute('aria-controls', 'schritte');
  const schritte = schritteBlock(dokument, training.einheiten);
  knopf.addEventListener('click', () => {
    const aufklappen = schritte.hidden;
    schritte.hidden = !aufklappen;
    knopf.setAttribute('aria-expanded', String(aufklappen));
    knopf.textContent = aufklappen ? 'Training schliessen' : 'Training ansehen';
  });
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

/**
 * Baut die Startseite auf. Das heutige Datum wird übergeben, damit Tests und
 * Screenshots ein festes Datum nutzen können.
 * @param {Document} dokument
 * @param {{ tagesform: object, plan: object | null, karten: object }} daten
 *   «plan» ist das Plan-Dokument der Woche, wie im Datenspeicher (Spec 004).
 * @param {string} heuteIso zum Beispiel «2026-12-31»
 */
export function startseiteAufbauen(dokument, daten, heuteIso) {
  kopfFuellen(dokument, daten?.tagesform, heuteIso);
  kartenFuellen(dokument, daten?.karten, heuteIso);

  const wochenplan = wochenplanBestimmen(daten?.plan, heuteIso);
  const trainings = wochenplan.einheiten;
  const zeile = dokument.getElementById('tageszeile');
  const bereich = dokument.getElementById('training');
  const knoepfe = wocheBerechnen(heuteIso).map((tag) => {
    const knopf = tagKnopf(dokument, tag, tagWort(trainings, tag.iso));
    knopf.addEventListener('click', () => waehlen(tag.iso));
    return { iso: tag.iso, knopf };
  });
  dokument.getElementById('woche').replaceChildren(...knoepfe.map((k) => k.knopf));

  // Nur Woche und Training ändern sich, der Kopfbereich bleibt auf heute.
  function waehlen(iso) {
    for (const { iso: tagIso, knopf } of knoepfe) knopf.setAttribute('aria-pressed', String(tagIso === iso));
    zeile.textContent = wochenplan.zustand === 'zu-neu' ? ZU_NEU_SATZ : tageszeileBestimmen(trainings, iso, heuteIso);
    trainingZeigen(dokument, bereich, wochenplan, iso, heuteIso);
  }
  waehlen(heuteIso);
}
