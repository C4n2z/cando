// Regeln für einen Schritt des Trainingsplans (Spec 004, Abschnitt 3).
// Reine Funktionen, ohne Oberfläche.
//
// Prüfen: Ein ungültiger Wert (Text statt Zahl, 0, negativ, von grösser als bis)
// fällt einzeln weg, der Rest des Schritts bleibt. Nie wird ein Wert erfunden.
// Formatieren: über format.js, damit alles so aussieht wie in den Karten.
import {
  BIS, NBSP, minuteSekunde, paceText, zahlKurz, zahlText, zeitText,
} from './format.js';

export const GEWICHT_UNBEKANNT = 'Gewicht noch nicht bekannt';
export const STARTGEWICHT_SATZ = 'Beginne leicht und steigere, bis noch 2 saubere Wiederholungen möglich wären. '
  + 'Dieses Gewicht ist dein Startwert.';

/**
 * Satz zum Startgewicht mit dem oberen Wert der Reserve, zum Beispiel 3–4 → «noch 4».
 * Entscheid von Can, weicht von Spec 004 ab (dort fest 2). Alles, was keine
 * ganze Zahl ab 1 ist, ergibt den Satz mit 2. Nie «noch 0» oder «noch 2,5».
 */
export function startgewichtSatz(reserveOben) {
  if (typeof reserveOben !== 'number' || !Number.isInteger(reserveOben) || reserveOben < 1) return STARTGEWICHT_SATZ;
  const menge = reserveOben === 1 ? '1 saubere Wiederholung möglich wäre' : `${reserveOben} saubere Wiederholungen möglich wären`;
  return `Beginne leicht und steigere, bis noch ${menge}. Dieses Gewicht ist dein Startwert.`;
}
export const OHNE_BESCHREIBUNG = 'Schritt ohne Beschreibung';

// Hilfen zum Prüfen, auch für den ganzen Plan
export const istZahl = (x) => typeof x === 'number' && Number.isFinite(x);
export const istObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
export const textVon = (x) => (typeof x === 'string' ? x.trim() : '');
/** Ganze Zahl grösser als 0 nach dem Runden, sonst null. */
export const ganz = (x) => (istZahl(x) && Math.round(x) > 0 ? Math.round(x) : null);
/** Zahl grösser als 0 mit höchstens einer Nachkommastelle, sonst null. */
export const zehntel = (x) => (istZahl(x) && Math.round(x * 10) > 0 ? Math.round(x * 10) / 10 : null);

/**
 * Bereich { von, bis } aus ganzen Zahlen: [von] oder [von, bis], sonst null.
 * Fehlt «bis» oder ist es gleich «von», bleibt ein Wert.
 */
export function bereichPruefen(bereich, hoechstens = Infinity) {
  if (!istObjekt(bereich)) return null;
  const von = ganz(bereich.von);
  if (von === null || von > hoechstens) return null;
  if (bereich.bis === undefined || bereich.bis === null) return [von];
  const bis = ganz(bereich.bis);
  if (bis === null || bis > hoechstens || von > bis) return null;
  return von === bis ? [von] : [von, bis];
}

export const bereichText = (werte) => werte.map((zahl) => zahlText(zahl)).join(BIS);
/** Einzahl nur, wenn der einzige Wert 1 ist. */
export const wort = (werte, einzahl, mehrzahl) => (werte.length === 1 && werte[0] === 1 ? einzahl : mehrzahl);

export function distanzText(meter) {
  if (meter >= 1000 && meter % 100 === 0) return `${zahlKurz(meter / 1000)}${NBSP}km`;
  return `${zahlText(meter)}${NBSP}m`;
}

/** Dauer pro Runde in Sekunden. dauerMin gewinnt, wenn beide gültig sind. */
export function dauerSekunden(schritt) {
  if (istZahl(schritt.dauerMin)) {
    const aus = ganz(schritt.dauerMin * 60);
    if (aus !== null) return aus;
  }
  return ganz(schritt.dauerSek);
}

/** Menge eines Gewichts: «32 kg», bei 2 Stück «32 kg pro Hand», ab 3 Stück «3 × 32 kg». */
function gewichtMenge(kg, anzahl) {
  const menge = `${zahlKurz(kg)}${NBSP}kg`;
  if (anzahl === 2) return `${menge} pro Hand`;
  if (anzahl !== null && anzahl >= 3) return `${anzahl}${NBSP}×${NBSP}${menge}`;
  return menge;
}

/**
 * Gewicht: «9 kg · Pro», «32 kg pro Hand · Pro», «3 × 32 kg · Pro».
 * «pro Hand» bei 2 Stück ist ein Entscheid von Can und weicht von Spec 004 ab.
 * Ist ein Gewicht vorgesehen, aber «kg» fehlt oder ist ungültig:
 * «Gewicht noch nicht bekannt», nie eine Zahl.
 */
function gewichtAngabe(gewicht) {
  const kg = zehntel(gewicht.kg);
  if (kg === null) return { text: GEWICHT_UNBEKANNT, unbekannt: true };
  const stufe = textVon(gewicht.stufe);
  const menge = gewichtMenge(kg, ganz(gewicht.anzahl));
  return { text: stufe ? `${menge} · ${stufe}` : menge, unbekannt: false };
}

/**
 * Pace und Laufband zusammen: «4:45–4:50/km · 12,4–12,6 km/h».
 * km/h = 3600 / Sekunden pro km, aus dem ungerundeten Wert. Die kleinere
 * Geschwindigkeit gehört zur langsameren Pace und steht zuerst.
 * Geschätzt: «ca.» davor; ein einzelner Wert zusätzlich mit «(geschätzt)».
 */
export function tempoText(pace) {
  const zeilen = tempoZeilen(pace);
  if (zeilen === null) return null;
  // Im Text steht «ca.» nur einmal vorne, es gilt für beide Teile
  return `${zeilen[0]} · ${zeilen[1].replace(`ca.${NBSP}`, '')}`;
}

/**
 * Pace und km/h als zwei Zeilen für die Anzeige, ohne «·»:
 * [«4:45–4:50/km», «12,4–12,6 km/h»]. Geschätzt hat jede Zeile «ca.», weil
 * km/h aus der geschätzten Pace gerechnet ist. null bei ungültiger Pace.
 */
export function tempoZeilen(pace) {
  if (!istObjekt(pace) || !istZahl(pace.vonSek) || Math.round(pace.vonSek) <= 0) return null;
  let bisSek = pace.vonSek;
  if (pace.bisSek !== undefined && pace.bisSek !== null) {
    if (!istZahl(pace.bisSek) || Math.round(pace.bisSek) <= 0 || pace.vonSek > pace.bisSek) return null;
    bisSek = pace.bisSek;
  }
  const kmh = (sek) => zahlText(3600 / sek, 1);
  const einzeln = minuteSekunde(pace.vonSek) === minuteSekunde(bisSek);
  const paceTeil = einzeln ? paceText(pace.vonSek) : `${minuteSekunde(pace.vonSek)}${BIS}${paceText(bisSek)}`;
  const langsam = kmh(bisSek);
  const schnell = kmh(pace.vonSek);
  const kmhTeil = `${einzeln || langsam === schnell ? schnell : `${langsam}${BIS}${schnell}`}${NBSP}km/h`;
  if (pace.geschaetzt !== true) return [paceTeil, kmhTeil];
  return [`ca.${NBSP}${paceTeil}`, `ca.${NBSP}${kmhTeil}${einzeln ? ' (geschätzt)' : ''}`];
}

export function pauseText(pause) {
  if (!istObjekt(pause)) return null;
  const sek = ganz(pause.sek);
  const zusatz = textVon(pause.text);
  if (sek !== null) return `Pause${NBSP}${zeitText(sek)}${zusatz ? `, ${zusatz}` : ''}`;
  return zusatz ? `Pause: ${zusatz}` : null;
}

/** Eine weitere Menge gilt pro Runde: «je 400 m». */
const jeRunde = (menge) => ({ art: menge.art, text: `je${NBSP}${menge.text}` });

/**
 * Runden und Mengen pro Runde (Dauer, Distanz, Wiederholungen):
 * - Ohne Teile ziehen die Runden die erste Menge an sich: «3 × 9 min».
 * - Mit Teilen oder ohne Menge stehen die Runden allein: «6 Runden».
 * - Bei 1 Runde steht nur die Menge, ohne «1 ×».
 * - Bei 2 oder mehr Runden bekommt jede weitere Menge «je».
 */
function rundenUndMengen(runden, mengen, hatTeile) {
  if (runden === null) return mengen;
  if (!hatTeile && mengen.length > 0) {
    if (runden === 1) return mengen;
    const [erste, ...rest] = mengen;
    return [{ art: 'runden', text: `${runden}${NBSP}×${NBSP}${erste.text}` }, ...rest.map(jeRunde)];
  }
  const allein = { art: 'runden', text: `${runden}${NBSP}${runden === 1 ? 'Runde' : 'Runden'}` };
  return [allein, ...(runden >= 2 ? mengen.map(jeRunde) : mengen)];
}

/** Alle Angaben eines Schritts, in der Reihenfolge der Spec. */
function angabenBestimmen(schritt, hatTeile) {
  const angaben = [];
  let gewichtUnbekannt = false;
  let reserveOben = null;
  const neu = (art, text) => {
    if (text) angaben.push({ art, text });
  };

  const mengen = [];
  const dauer = dauerSekunden(schritt);
  if (dauer !== null) mengen.push({ art: 'dauer', text: zeitText(dauer) });
  const meter = ganz(schritt.distanzM);
  if (meter !== null) mengen.push({ art: 'distanz', text: distanzText(meter) });
  const wdh = bereichPruefen(schritt.wiederholungen);
  if (wdh) {
    mengen.push({ art: 'wiederholungen', text: `${bereichText(wdh)}${NBSP}${wort(wdh, 'Wiederholung', 'Wiederholungen')}` });
  }
  angaben.push(...rundenUndMengen(ganz(schritt.runden), mengen, hatTeile));
  if (istObjekt(schritt.gewicht)) {
    const gewicht = gewichtAngabe(schritt.gewicht);
    gewichtUnbekannt = gewicht.unbekannt;
    neu('gewicht', gewicht.text);
  }
  const tempo = tempoZeilen(schritt.pace);
  if (tempo) angaben.push({ art: 'tempo', text: tempoText(schritt.pace), zeilen: tempo });
  const steigung = zehntel(schritt.steigungProzent);
  if (steigung !== null) neu('steigung', `${zahlKurz(steigung)}${NBSP}%${NBSP}Steigung`);
  const puls = bereichPruefen(schritt.puls);
  if (puls) neu('puls', `Puls${NBSP}${bereichText(puls)}${NBSP}bpm`);
  const anstrengung = bereichPruefen(schritt.anstrengung, 10);
  if (anstrengung) neu('anstrengung', `Anstrengung${NBSP}${bereichText(anstrengung)}${NBSP}von${NBSP}10`);
  const reserve = bereichPruefen(schritt.reserve);
  if (reserve) {
    reserveOben = reserve[reserve.length - 1];
    neu('reserve', `${bereichText(reserve)}${NBSP}${wort(reserve, 'Wiederholung', 'Wiederholungen')} in Reserve`);
  }
  neu('pause', pauseText(schritt.pause));
  neu('hinweis', textVon(schritt.hinweis));
  return { angaben, gewichtUnbekannt, reserveOben };
}

/**
 * Reserve für den Satz zum Startgewicht (oberer Wert oder null):
 * Fehlt das eigene Gewicht, zuerst die eigene Reserve, sonst die des ersten Teils
 * ohne Gewicht. Fehlt es nur in einem Teil, zuerst dessen Reserve, sonst die eigene.
 */
export function startgewichtReserveBestimmen(eigenesUnbekannt, reserveOben, teile) {
  const teilReserve = teile.find((t) => t.gewichtUnbekannt)?.reserveOben ?? null;
  return eigenesUnbekannt ? reserveOben ?? teilReserve : teilReserve ?? reserveOben;
}

/**
 * Ein Schritt, geprüft und formatiert. null, wenn er kein Objekt ist.
 * «teile» gibt es nur eine Ebene tief: Teile in Teilen werden ignoriert.
 * «reserveOben»: oberer Wert der eigenen Reserve. «startgewichtReserve»: Reserve
 * für den Satz zum Startgewicht, siehe startgewichtReserveBestimmen.
 * @returns {{ text: string, angaben: { art: string, text: string }[], gewichtUnbekannt: boolean,
 *   reserveOben: number | null, startgewichtReserve: number | null, teile: object[] } | null}
 */
export function schrittBestimmen(schritt, mitTeilen = true) {
  if (!istObjekt(schritt)) return null;
  const teile = mitTeilen && Array.isArray(schritt.teile)
    ? schritt.teile.map((teil) => schrittBestimmen(teil, false)).filter(Boolean)
    : [];
  const { angaben, gewichtUnbekannt, reserveOben } = angabenBestimmen(schritt, teile.length > 0);
  return {
    text: textVon(schritt.text) || OHNE_BESCHREIBUNG,
    angaben,
    gewichtUnbekannt: gewichtUnbekannt || teile.some((teil) => teil.gewichtUnbekannt),
    reserveOben,
    startgewichtReserve: startgewichtReserveBestimmen(gewichtUnbekannt, reserveOben, teile),
    teile,
  };
}

/**
 * Arten, die gross erscheinen: Mengen, Gewicht und die Laufband-Einstellung
 * (Pace mit km/h und Steigung). Sie stehen in der Spec vorne.
 */
export const HAUPT_ARTEN = ['runden', 'dauer', 'distanz', 'wiederholungen', 'gewicht', 'tempo', 'steigung'];

/** Teilt die Angaben in «haupt» (gross) und «rest» (ruhig darunter). Die Reihenfolge bleibt. */
export function angabenTeilen(angaben) {
  const liste = Array.isArray(angaben) ? angaben : [];
  return {
    haupt: liste.filter((angabe) => HAUPT_ARTEN.includes(angabe.art)),
    rest: liste.filter((angabe) => !HAUPT_ARTEN.includes(angabe.art)),
  };
}
