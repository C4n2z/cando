// Empfehlung, Satz und «Warum?» im Kopfbereich (Spec 009, Abschnitte 3 bis 5). Reine Funktionen,
// ohne Oberfläche. Feste Sätze, kein Text von Claude. Die App rät nur, sie ändert den Plan nie
// (Planungsregel 4). Gemeldete Schmerzen gehen immer vor (Planungsregel 6), auch ohne Tagesform.
// Bewertet wird nur, was gemessen ist: Fehlt ein Wert, steht «Keine Messung», nie 0 oder der Normalwert.
import { rueckmeldungenOrdnen, schmerzenStand } from './vorschlag.js';
import { istObjekt, istZahl } from './schritt.js';

export const DURCHZIEHEN = 'Durchziehen';
export const ANPASSEN = 'Anpassen';
export const LOCKER = 'Locker machen';
export const ERHOLEN = 'Erholen';
export const KEINE_EMPFEHLUNG = 'Keine Empfehlung';
export const EMPFEHLUNG_FOLGT = 'Empfehlung folgt';
export const KEINE_TAGESFORM = 'Noch keine Tagesform';
export const EINLEITUNG = 'Heute kannst du';
export const SATZ_HOECHSTENS = 120;

/**
 * Wert der Tagesform an einem normalen Tag. Keine persönliche Zahl: Die Skala von athletedata
 * vergleicht Can mit seinen eigenen letzten 60 Tagen, ihre Mitte liegt um 65 (Spec 009, Abschnitt 3).
 */
export const NORMALER_TAG = 65;

// Grenzen nach der Tabelle in Abschnitt 3
const LOCKER_UNTER = 35;
const ANPASSEN_UNTER = 50;
const GUT_AB = 80;
const SCHLAF_SCHLECHT_UNTER = 60;

export const SAETZE = Object.freeze({
  laden: 'Sie wird gerade geladen. Bis dahin nach Gefühl trainieren.',
  fehler: 'Sie lässt sich gerade nicht laden. Trainiere nach Gefühl.',
  keine: 'Die Daten der letzten Nacht fehlen noch. Gleich deine Uhr mit Garmin ab.',
  ohneAngaben: 'Dafür fehlen heute Angaben. Trainiere nach Gefühl.',
  feedbackLaden: 'Dein Feedback wird noch geladen.',
  feedbackFehler: 'Dein Feedback lässt sich gerade nicht laden. Trainiere nach Gefühl.',
});

export const GRUENDE = Object.freeze({
  schmerzen: 'Du hast Schmerzen oder Krankheit gemeldet.',
  unklar: 'Ob du noch Schmerzen hast, ist unklar.',
  schlaf: 'Du hast schlecht geschlafen.',
  ruhepuls: 'Dein Ruhepuls ist höher als sonst.',
  hrv: 'Deine HRV ist tiefer als sonst.',
  weniger: 'Du bist weniger erholt als sonst.',
  normal: 'Du bist normal erholt.',
  gut: 'Du bist gut erholt.',
});

export const PAUSE_SATZ = 'Mach Pause und lass es abklären, wenn es bleibt.';
export const FERTIG_SATZ = 'Für heute bist du fertig.';
export const RUHE_SATZ = 'Heute ist Ruhe geplant.';

// Was tun, nach Art der ersten offenen Einheit und Empfehlung (Tabelle in Abschnitt 4)
const TUN = Object.freeze({
  lauf: { durchziehen: 'Lauf wie geplant.', anpassen: 'Lauf am langsamen Ende der Pace.', locker: 'Lauf nur ganz locker oder mach Pause.' },
  kraft: { durchziehen: 'Trainier wie geplant.', anpassen: 'Mach pro Übung 1 Satz weniger.', locker: 'Lass die Kraft heute weg oder mach sie leicht.' },
  kurs: { durchziehen: 'Trainier wie geplant.', anpassen: 'Nimm heute etwas Tempo raus.', locker: 'Geh nur locker mit oder mach Pause.' },
});

export const WARUM_ERKLAERUNG = 'HRV ist der Abstand zwischen deinen Herzschlägen. Höher als sonst heisst meist: gut erholt.';
export const WARUM_QUELLE = 'Werte von Garmin, Tagesform von athletedata.';
export const KEINE_MESSUNG = 'Keine Messung';

/**
 * Stand von «Schmerzen oder krank» für den Kopf: 'laden', 'fehler', 'ja', 'unklar' oder 'nein'.
 * Dieselbe Regel und dieselbe Liste wie bei den Gewichten und beim Coach (schmerzenStand über alle
 * geladenen Rückmeldungen bis heute), damit sich Kopf und Gewichte nie widersprechen.
 * - stand: Stand der Rückmeldungen ({ zustand: 'laden' | 'fehler' } oder { zustand: 'da', daten })
 */
export function schmerzenFuerKopf(stand, heuteIso) {
  if (stand?.zustand === 'laden') return 'laden';
  if (stand?.zustand !== 'da' || !Array.isArray(stand.daten)) return 'fehler';
  return schmerzenStand(rueckmeldungenOrdnen(stand.daten), heuteIso).zustand;
}

/** true, wenn die Tagesform von heute ist und einen Wert hat. */
export function tagesformVonHeute(tagesform, heuteIso) {
  return istObjekt(tagesform) && tagesform.datum === heuteIso && istZahl(tagesform.wert);
}

/** Wert, wie ihn der Ring zeigt: gerundet. Mit ihm wird auch gerechnet (49,6 zeigt 50 und ist 50). */
const ringWert = (tagesform) => Math.round(tagesform.wert);

/**
 * Zeichen in der Reihenfolge für den Satz: Schlaf, Ruhepuls, HRV. Jedes zählt 1. Gezählt wird nur,
 * was gemessen ist: ohne z kein Zeichen, ohne Schlafwert keines.
 */
export function zeichenBestimmen(tagesform) {
  const zeichen = [];
  if (istZahl(tagesform?.schlaf?.wert) && tagesform.schlaf.wert < SCHLAF_SCHLECHT_UNTER) zeichen.push('schlaf');
  if (istZahl(tagesform?.ruhepuls?.z) && tagesform.ruhepuls.z >= 1) zeichen.push('ruhepuls');
  if (istZahl(tagesform?.hrv?.z) && tagesform.hrv.z <= -1) zeichen.push('hrv');
  return zeichen;
}

/**
 * Empfehlung (Abschnitt 3), die erste zutreffende Zeile gilt.
 * - tagesform: Dokument von heute (geprüft) oder null. Ist es nicht von heute, zählt es nicht.
 * - schmerzen: aus schmerzenFuerKopf
 * Ergebnis { stufe: 'locker' | 'anpassen' | 'durchziehen' | null, grund }.
 * grund: 'schmerzen', 'unklar', 'feedback-laden', 'feedback-fehler', 'ohne-tagesform', 'ohne-angaben',
 * oder bei einer Stufe aus den Daten das erste Zeichen ('schlaf', 'ruhepuls', 'hrv') bzw. 'weniger',
 * 'normal', 'gut'.
 */
export function empfehlungBestimmen({ tagesform, schmerzen, heuteIso }) {
  if (schmerzen === 'ja') return { stufe: 'locker', grund: 'schmerzen' };
  if (schmerzen === 'unklar') return { stufe: 'locker', grund: 'unklar' };
  if (schmerzen === 'laden') return { stufe: null, grund: 'feedback-laden' };
  if (schmerzen !== 'nein') return { stufe: null, grund: 'feedback-fehler' };
  if (!tagesformVonHeute(tagesform, heuteIso)) return { stufe: null, grund: 'ohne-tagesform' };
  // HRV und Ruhepuls fehlen beide: Bewertet werden kann nur, was einen Vergleich (z) hat
  if (!istZahl(tagesform.hrv?.z) && !istZahl(tagesform.ruhepuls?.z)) return { stufe: null, grund: 'ohne-angaben' };
  const wert = ringWert(tagesform);
  const zeichen = zeichenBestimmen(tagesform);
  let grund = 'normal';
  if (zeichen.length > 0) [grund] = zeichen;
  else if (wert < ANPASSEN_UNTER) grund = 'weniger';
  else if (wert >= GUT_AB) grund = 'gut';
  if (wert < LOCKER_UNTER || zeichen.length >= 2) return { stufe: 'locker', grund };
  if (wert < ANPASSEN_UNTER || zeichen.length === 1) return { stufe: 'anpassen', grund };
  return { stufe: 'durchziehen', grund };
}

/**
 * Was heute ansteht (Abschnitt 4): die erste Einheit ausser «ruhe», die noch nicht erledigt ist.
 * - einheiten: geprüfte Einheiten von heute in der Reihenfolge des Plans, oder null ohne Plan
 * - erledigt(einheit, position): true, wenn sie erledigt ist (wie in Spec 006 und 007)
 * Ergebnis 'lauf', 'kraft', 'kurs' (auch Geräte und ohne Art), 'ruhe' (nichts zu trainieren),
 * 'fertig' (alle erledigt) oder 'ohne' (kein Plan).
 */
export function heuteBestimmen(einheiten, erledigt = () => false) {
  if (!Array.isArray(einheiten)) return 'ohne';
  const zuTrainieren = einheiten.map((einheit, position) => ({ einheit, position })).filter(({ einheit }) => einheit?.art !== 'ruhe');
  if (zuTrainieren.length === 0) return 'ruhe';
  const offen = zuTrainieren.find(({ einheit, position }) => !erledigt(einheit, position));
  if (!offen) return 'fertig';
  if (offen.einheit.art === 'lauf' || offen.einheit.art === 'kraft') return offen.einheit.art;
  return 'kurs';
}

/** Satz zum Tun, oder '' (ohne Plan kein Satz, der zu einem Training auffordert). */
function tunSatz(stufe, grund, heute) {
  if (grund === 'schmerzen') return PAUSE_SATZ;
  if (heute === 'fertig') return FERTIG_SATZ;
  if (heute === 'ruhe') return RUHE_SATZ;
  return TUN[heute]?.[stufe] ?? '';
}

/**
 * Satz unter der Empfehlung: zuerst der Grund, dann was er heute tun kann. Höchstens 120 Zeichen.
 * - empfehlung: aus empfehlungBestimmen mit einer Stufe, heute: aus heuteBestimmen
 */
export function kopfSatzBestimmen(empfehlung, heute) {
  return [GRUENDE[empfehlung.grund], tunSatz(empfehlung.stufe, empfehlung.grund, heute)].filter(Boolean).join(' ');
}

const ganzText = (x) => String(Math.round(x));

/** Minuten als «7 h 40 min». */
export function schlafDauerText(minuten) {
  const ganz = Math.round(minuten);
  return `${Math.floor(ganz / 60)} h ${ganz % 60} min`;
}

/**
 * Die vier Zeilen bei «Warum?» (Abschnitt 5), nur aus dem Dokument von heute.
 * Ergebnis [{ name, wert }]. Fehlt ein Wert: «Keine Messung». Normalwerte immer mit Einheit.
 */
export function warumZeilen(tagesform, heuteIso) {
  const heute = istObjekt(tagesform) && tagesform.datum === heuteIso ? tagesform : {};
  const messung = (m, feld, einheit) => {
    if (!istZahl(m?.[feld])) return KEINE_MESSUNG;
    const text = `${ganzText(m[feld])} ${einheit}`;
    return istZahl(m.normal) ? `${text}, sonst um ${ganzText(m.normal)} ${einheit}` : text;
  };
  let schlaf = KEINE_MESSUNG;
  if (istZahl(heute.schlaf?.min)) {
    schlaf = schlafDauerText(heute.schlaf.min);
    if (istZahl(heute.schlaf.wert)) schlaf += `, Schlafwert ${ganzText(heute.schlaf.wert)} von 100`;
  }
  const tagesformText = istZahl(heute.wert)
    ? `${Math.round(heute.wert)} von 100, dein normaler Tag liegt um ${NORMALER_TAG} von 100` : KEINE_MESSUNG;
  return [
    { name: 'Schlaf', wert: schlaf },
    { name: 'HRV', wert: messung(heute.hrv, 'ms', 'ms') },
    { name: 'Ruhepuls', wert: messung(heute.ruhepuls, 'bpm', 'bpm') },
    { name: 'Tagesform', wert: tagesformText },
  ];
}

const TITEL = { locker: LOCKER, anpassen: ANPASSEN, durchziehen: DURCHZIEHEN };

/**
 * Alles, was der Kopfbereich zeigt.
 * - tagesform: geprüftes Dokument «tagesform/<heute>» oder null
 * - lage: 'laden' (noch keine Antwort), 'keine' (Antwort ohne Daten von heute), 'fehler' (Holen
 *   gescheitert) oder 'da'. Mit einer Tagesform von heute zählt sie nicht mehr.
 * - schmerzen: aus schmerzenFuerKopf, heute: aus heuteBestimmen
 * Ergebnis { wert, ringText, ringLabel, einleitung, titel, satz, warum }. wert null: Ring leer.
 * warum: Zeilen für «Warum?» oder null (ohne Tagesform und ohne Schmerzen kein Knopf).
 */
export function kopfAusTagesform({ tagesform, lage = 'laden', schmerzen, heute = 'ohne', heuteIso }) {
  const vonHeute = tagesformVonHeute(tagesform, heuteIso);
  const ring = vonHeute
    ? { wert: ringWert(tagesform), ringText: String(ringWert(tagesform)), ringLabel: `Tagesform ${ringWert(tagesform)} von 100` }
    : { wert: null, ringText: 'Keine Daten', ringLabel: 'Tagesform: keine Daten' };
  const empfehlung = empfehlungBestimmen({ tagesform, schmerzen, heuteIso });
  const warum = vonHeute || schmerzen === 'ja' || schmerzen === 'unklar' ? warumZeilen(tagesform, heuteIso) : null;
  const ohne = (titel, satz) => ({ ...ring, einleitung: '', titel, satz, warum });

  if (empfehlung.stufe !== null) {
    // Alle Einheiten erledigt: «Erholen». Gemeldete Schmerzen bleiben immer «Locker machen» (Kriterium 3).
    const titel = heute === 'fertig' && empfehlung.grund !== 'schmerzen' ? ERHOLEN : TITEL[empfehlung.stufe];
    return { ...ring, einleitung: EINLEITUNG, titel, satz: kopfSatzBestimmen(empfehlung, heute), warum };
  }
  if (!vonHeute) {
    const satz = { laden: SAETZE.laden, fehler: SAETZE.fehler }[lage] ?? SAETZE.keine;
    return ohne(KEINE_TAGESFORM, satz);
  }
  if (empfehlung.grund === 'feedback-laden') return ohne(EMPFEHLUNG_FOLGT, SAETZE.feedbackLaden);
  if (empfehlung.grund === 'feedback-fehler') return ohne(KEINE_EMPFEHLUNG, SAETZE.feedbackFehler);
  return ohne(KEINE_EMPFEHLUNG, SAETZE.ohneAngaben);
}
