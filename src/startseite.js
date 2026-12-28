// Anzeige der Startseite. Alle Werte kommen mit textContent auf die Seite,
// nie als HTML. Gerechnet wird in datum.js, kopf.js und training.js.
import { datumLang, wocheBerechnen } from './datum.js';
import { KEINE_DATEN, kartenBestimmen, standardAuswahl } from './karten.js';
import { kopfBestimmen } from './kopf.js';
import { STARTGEWICHT_SATZ } from './schritt.js';
import {
  OHNE_PLAN_KURZ, OHNE_PLAN_TITEL, ZU_NEU_SATZ, ZU_NEU_TITEL, ZU_NEU_TUN,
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

/** Aufklappbare Schritte. Bei mehreren Einheiten steht der Titel über ihren Schritten. */
function schritteBlock(dokument, einheiten) {
  const bereich = element(dokument, 'div', 'schritte');
  bereich.id = 'schritte';
  bereich.hidden = true;
  for (const einheit of einheiten) {
    if (einheiten.length > 1) bereich.append(element(dokument, 'h4', 'schritte-titel', einheit.titel));
    if (einheit.schritte.length === 0) {
      bereich.append(element(dokument, 'p', 'training-satz', 'Für diese Einheit sind noch keine Schritte hinterlegt.'));
      continue;
    }
    const liste = element(dokument, 'ol', 'schritte-liste');
    // Übergang bis Teil 2b: die Angaben in einer Zeile nach dem Text.
    // Der Satz zum Startgewicht steht einmal pro Einheit, beim ersten Schritt mit unbekanntem Gewicht.
    let startgewichtOffen = true;
    for (const schritt of einheit.schritte) {
      const punkt = element(dokument, 'li', 'schritt');
      punkt.append(element(dokument, 'span', 'schritt-text', schritt.text));
      if (schritt.angaben.length > 0) {
        punkt.append(element(dokument, 'span', 'schritt-dauer', schritt.angaben.map((angabe) => angabe.text).join(' · ')));
      }
      if (startgewichtOffen && schritt.gewichtUnbekannt) {
        startgewichtOffen = false;
        punkt.append(element(dokument, 'p', 'schritt-startgewicht', STARTGEWICHT_SATZ));
      }
      liste.append(punkt);
    }
    bereich.append(liste);
  }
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
