// Regeln für die kompakte Ansicht der Schritte (Spec 005, Abschnitte 1 und 2).
// Reine Funktionen, ohne Oberfläche. Sie arbeiten auf dem rohen Schritt aus dem
// Plan und nutzen dieselben Prüf- und Formatregeln wie schritt.js, damit ein
// Wert überall gleich aussieht. Ungültige Werte fallen einzeln weg.
//
// Eine Zeile: links der Name, rechts gross die Menge und das Gewicht, ruhig
// darunter der Rest. Ein Rahmen: ein Schritt mit Teilen, die Teile sind Zeilen.
import { NBSP, zahlKurz, zeitText } from './format.js';
import {
  GEWICHT_UNBEKANNT, OHNE_BESCHREIBUNG, bereichPruefen, bereichText, dauerSekunden, distanzText, ganz,
  istObjekt, pauseText, startgewichtReserveBestimmen, startgewichtSatz, tempoText, tempoZeilen, textVon,
  wort, zehntel,
} from './schritt.js';
import { schrittUebung } from './uebung.js';

/** Kurzform für Wiederholungen, klein neben der Zahl wie «kg». */
export const WDH = 'Wdh.';

/** Bereich zum Vorlesen: [8, 10] → «8 bis 10». Der Strich würde sonst als «Strich» gelesen. */
const bereichVorlesen = (werte) => werte.join(' bis ');

/**
 * Mengen eines Schritts in dieser Reihenfolge: Dauer, Distanz, Wiederholungen.
 * gross: was in der Spalte steht, klein: Einheit daneben (nur «Wdh.»),
 * vorlesen: Text für Vorlesegeräte, text: kurze Form für ruhige Zeilen.
 */
function mengenBestimmen(schritt) {
  const mengen = [];
  const einfach = (text) => ({ gross: text, klein: null, vorlesen: text, text });
  const dauer = dauerSekunden(schritt);
  if (dauer !== null) mengen.push(einfach(zeitText(dauer)));
  const meter = ganz(schritt.distanzM);
  if (meter !== null) mengen.push(einfach(distanzText(meter)));
  const wdh = bereichPruefen(schritt.wiederholungen);
  if (wdh) {
    const zahl = bereichText(wdh);
    mengen.push({
      gross: zahl,
      klein: WDH,
      vorlesen: `${bereichVorlesen(wdh)} ${wort(wdh, 'Wiederholung', 'Wiederholungen')}`,
      text: `${zahl}${NBSP}${WDH}`,
    });
  }
  return mengen;
}

const rundenWort = (runden) => `${runden}${NBSP}${runden === 1 ? 'Runde' : 'Runden'}`;

/**
 * Menge für die Spalte und weitere Mengen für unter den Namen:
 * - Ab 2 Runden zieht die erste Menge die Runden an sich: «3 × 9 min»,
 *   vorgelesen «3 Runden mit 9 min». Weitere Mengen bekommen «je».
 * - Bei 1 Runde steht nur die Menge, ohne «1 ×».
 * - Runden ohne Menge stehen allein: «3 Runden».
 */
function spalteUndWeitere(runden, mengen) {
  if (mengen.length === 0) {
    if (runden === null) return { menge: null, weitere: [] };
    const text = rundenWort(runden);
    return { menge: { gross: text, klein: null, vorlesen: text }, weitere: [] };
  }
  const [erste, ...rest] = mengen;
  if (runden === null || runden === 1) {
    return { menge: { gross: erste.gross, klein: erste.klein, vorlesen: erste.vorlesen }, weitere: rest.map((m) => m.text) };
  }
  return {
    menge: {
      gross: `${runden}${NBSP}×${NBSP}${erste.gross}`,
      klein: erste.klein,
      vorlesen: `${runden} Runden mit ${erste.vorlesen}`,
    },
    weitere: rest.map((m) => `je${NBSP}${m.text}`),
  };
}

/**
 * Gewicht für die Spalte. null, wenn der Schritt kein Gewicht vorsieht.
 * Bekannt: «32» und «kg», bei 2 Stück darunter «pro Hand», ab 3 «3 Stück».
 * Unbekannt («kg» fehlt oder ist ungültig): «?», nie 0 und nie eine erfundene
 * Zahl. Die Anzahl bleibt, sie ist bekannt.
 * «kg» ist die Zahl, wie sie dasteht (auf 0,1 kg), oder null: Mit ihr rechnet der Vorschlag
 * (Spec 006), damit Rechnung und Anzeige vom selben Wert ausgehen.
 */
function gewichtBestimmen(gewicht) {
  if (!istObjekt(gewicht)) return null;
  const kg = zehntel(gewicht.kg);
  const anzahl = ganz(gewicht.anzahl);
  let zusatz = null;
  if (anzahl === 2) zusatz = `pro${NBSP}Hand`;
  else if (anzahl !== null && anzahl >= 3) zusatz = `${anzahl}${NBSP}Stück`;
  if (kg === null) {
    return {
      gross: '?', klein: null, zusatz, vorlesen: zusatz ? `${GEWICHT_UNBEKANNT}, ${zusatz}` : GEWICHT_UNBEKANNT, unbekannt: true, kg: null,
    };
  }
  const zahl = zahlKurz(kg);
  let vorlesen = `${zahl} kg`;
  if (anzahl === 2) vorlesen = `${zahl} kg pro Hand`;
  else if (zusatz) vorlesen = `${anzahl} Stück, je ${zahl} kg`;
  return {
    gross: zahl, klein: 'kg', zusatz, vorlesen, unbekannt: false, kg,
  };
}

/** Steigung als Text, zum Beispiel «1 % Steigung», oder null. */
function steigungText(schritt) {
  const steigung = zehntel(schritt.steigungProzent);
  return steigung === null ? null : `${zahlKurz(steigung)}${NBSP}%${NBSP}Steigung`;
}

/**
 * Tempo fürs Laufband: km/h gross, darunter Pace und Steigung.
 * Aus tempoZeilen, also gleich wie Spec 004. Geschätzt: «ca.» vor beiden.
 * Bei einem einzelnen geschätzten Wert darf « (geschätzt)» auf eine neue Zeile
 * rutschen; Zahl und Einheit bleiben trotzdem zusammen.
 */
function tempoBestimmen(schritt) {
  const zeilen = tempoZeilen(schritt.pace);
  if (zeilen === null) return null;
  const steigung = steigungText(schritt);
  return { kmh: zeilen[1], darunter: steigung ? `${zeilen[0]} · ${steigung}` : zeilen[0] };
}

/** Puls, Anstrengung und Reserve als ruhige Texte, in dieser Reihenfolge. */
function koerperAngaben(schritt) {
  const texte = [];
  const puls = bereichPruefen(schritt.puls);
  if (puls) texte.push(`Puls${NBSP}${bereichText(puls)}${NBSP}bpm`);
  const anstrengung = bereichPruefen(schritt.anstrengung, 10);
  if (anstrengung) texte.push(`Anstrengung${NBSP}${bereichText(anstrengung)}${NBSP}von${NBSP}10`);
  const reserve = bereichPruefen(schritt.reserve);
  if (reserve) texte.push(`${bereichText(reserve)}${NBSP}${wort(reserve, 'Wiederholung', 'Wiederholungen')} in Reserve`);
  return texte;
}

/** Oberer Wert der Reserve oder null. */
function reserveObenBestimmen(schritt) {
  const reserve = bereichPruefen(schritt.reserve);
  return reserve ? reserve[reserve.length - 1] : null;
}

const name = (schritt) => textVon(schritt.text) || OHNE_BESCHREIBUNG;
const stufeVon = (schritt) => (istObjekt(schritt.gewicht) ? textVon(schritt.gewicht.stufe) : '');

/**
 * Ein Schritt als Zeile. null, wenn er kein Objekt ist. «teile» werden hier
 * nicht beachtet, dafür gibt es rahmenBestimmen.
 * ruhig: unter dem Namen, in dieser Reihenfolge: weitere Mengen, Steigung ohne
 * Pace, Stufe, Puls, Anstrengung, Reserve, Pause, Hinweis.
 * startgewichtReserve: oberer Wert der Reserve, wenn das Gewicht unbekannt ist.
 * uebung: die Übung für den Gewichtsvorschlag (uebung.js) oder null. grund: Satz zum Gewicht,
 * hier immer null; anzeigenMitVorschlag (vorschlaganzeige.js) setzt ihn.
 */
export function zeileBestimmen(schritt) {
  if (!istObjekt(schritt)) return null;
  const { menge, weitere } = spalteUndWeitere(ganz(schritt.runden), mengenBestimmen(schritt));
  const gewicht = gewichtBestimmen(schritt.gewicht);
  const tempo = tempoBestimmen(schritt);
  const ruhig = [...weitere];
  const steigung = steigungText(schritt);
  if (!tempo && steigung) ruhig.push(steigung);
  const stufe = stufeVon(schritt);
  if (stufe) ruhig.push(stufe);
  ruhig.push(...koerperAngaben(schritt));
  const pause = pauseText(schritt.pause);
  if (pause) ruhig.push(pause);
  const hinweis = textVon(schritt.hinweis);
  if (hinweis) ruhig.push(hinweis);
  const gewichtUnbekannt = gewicht?.unbekannt === true;
  const reserveOben = reserveObenBestimmen(schritt);
  return {
    name: name(schritt),
    menge,
    gewicht,
    tempo,
    ruhig,
    gewichtUnbekannt,
    reserveOben,
    startgewichtReserve: gewichtUnbekannt ? reserveOben : null,
    uebung: schrittUebung(schritt),
    grund: null,
  };
}

/** Besteht der Name nur aus derselben Rundenzahl («6», «6 Runden»), fällt er weg. */
function nurRundenzahl(text, runden) {
  const treffer = /^(\d+)(\s*runden?)?$/i.exec(text);
  return treffer !== null && Number(treffer[1]) === runden;
}

/**
 * Ein Schritt mit Teilen als Rahmen. null, wenn er kein Objekt ist oder keinen
 * gültigen Teil hat.
 * - kopf: «6 Runden», ohne gültige Runden der Name. pause: rechts im Kopf.
 * - unterKopf: der Name (ausser er ist nur die Rundenzahl), dann eigene Mengen
 *   («je 400 m»), Gewicht, Tempo und Stufe als ruhiger Text.
 * - teile: Zeilen. unten: Puls, Anstrengung, Reserve und Hinweis des Schritts.
 */
export function rahmenBestimmen(schritt) {
  if (!istObjekt(schritt) || !Array.isArray(schritt.teile)) return null;
  const teile = schritt.teile.map(zeileBestimmen).filter(Boolean);
  if (teile.length === 0) return null;
  const titel = name(schritt);
  const runden = ganz(schritt.runden);
  const unterKopf = [];
  if (runden !== null && !nurRundenzahl(titel, runden)) unterKopf.push(titel);
  const mengen = mengenBestimmen(schritt).map((m) => m.text);
  unterKopf.push(...(runden !== null && runden >= 2 ? mengen.map((t) => `je${NBSP}${t}`) : mengen));
  const gewicht = gewichtBestimmen(schritt.gewicht);
  const gewichtStelle = gewicht ? unterKopf.length : -1;
  // Unbekannt: «Gewicht noch nicht bekannt, pro Hand», die Anzahl bleibt
  if (gewicht) unterKopf.push(gewicht.unbekannt ? gewicht.vorlesen : gewicht.vorlesen.replaceAll(' ', NBSP));
  const tempo = tempoText(schritt.pace);
  const steigung = steigungText(schritt);
  if (tempo) unterKopf.push(steigung ? `${tempo} · ${steigung}` : tempo);
  else if (steigung) unterKopf.push(steigung);
  const stufe = stufeVon(schritt);
  if (stufe) unterKopf.push(stufe);
  const unten = koerperAngaben(schritt);
  const hinweis = textVon(schritt.hinweis);
  if (hinweis) unten.push(hinweis);
  const eigenesUnbekannt = gewicht?.unbekannt === true;
  const reserveOben = reserveObenBestimmen(schritt);
  return {
    kopf: runden === null ? titel : rundenWort(runden),
    pause: pauseText(schritt.pause),
    unterKopf,
    teile,
    unten,
    gewichtUnbekannt: eigenesUnbekannt || teile.some((teil) => teil.gewichtUnbekannt),
    startgewichtReserve: startgewichtReserveBestimmen(eigenesUnbekannt, reserveOben, teile),
    // Für den Gewichtsvorschlag des Rahmens selbst (vorschlaganzeige.js)
    eigenesUnbekannt,
    reserveOben,
    gewicht,
    gewichtStelle,
    uebung: schrittUebung(schritt),
    grund: null,
  };
}

/** Rahmen, wenn es gültige Teile gibt, sonst Zeile. null, wenn der Schritt kein Objekt ist. */
export function schrittAnzeigeBestimmen(schritt) {
  const rahmen = rahmenBestimmen(schritt);
  if (rahmen) return { art: 'rahmen', ...rahmen };
  const zeile = zeileBestimmen(schritt);
  return zeile ? { art: 'zeile', ...zeile } : null;
}

/** Anfang des Satzes, der das «?» in der Gewichtsspalte erklärt. */
export const FRAGEZEICHEN_SATZ = `? heisst: ${GEWICHT_UNBEKANNT}.`;

/**
 * Satz einmal pro Einheit, wenn ein Gewicht unbekannt ist, sonst null.
 * Die Reserve kommt aus der ersten Anzeige mit unbekanntem Gewicht
 * (Entscheid von Can in Spec 004: oberer Wert der Reserve, sonst 2).
 * Pro Einheit aufrufen, nie für einen ganzen Tag.
 */
export function gewichtHinweisBestimmen(anzeigen) {
  if (!Array.isArray(anzeigen)) return null;
  const erste = anzeigen.find((anzeige) => istObjekt(anzeige) && anzeige.gewichtUnbekannt === true);
  if (!erste) return null;
  return `${FRAGEZEICHEN_SATZ} ${startgewichtSatz(erste.startgewichtReserve)}`;
}

/** Die Grundbreite der Gewichtsspalte reicht für 4 Zeichen wie «22,5». */
const GEWICHT_ZEICHEN = 4;

/**
 * Breite der Gewichtsspalte für alle Zeilen einer Einheit, auch im Rahmen,
 * damit die Gewichte untereinander stehen (Spec 005, Kriterium 2).
 * 66 px, für jedes weitere Zeichen 0,6 em mehr («102,5» → calc(66px + 0.6em)).
 * null, wenn keine Zeile der Einheit ein Gewicht hat: Dann fällt die Spalte weg.
 */
export function gewichtBreiteBestimmen(anzeigen) {
  if (!Array.isArray(anzeigen)) return null;
  const zeilen = anzeigen.filter(istObjekt)
    .flatMap((anzeige) => (anzeige.art === 'rahmen' && Array.isArray(anzeige.teile) ? anzeige.teile : [anzeige]));
  const laengen = zeilen.filter((zeile) => istObjekt(zeile?.gewicht)).map((zeile) => String(zeile.gewicht.gross).length);
  if (laengen.length === 0) return null;
  const mehr = Math.max(...laengen) - GEWICHT_ZEICHEN;
  return mehr > 0 ? `calc(66px + ${zahlKurz(mehr * 0.6).replace(',', '.')}em)` : '66px';
}
