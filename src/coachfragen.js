// Fragt Claude nach dem Text vom Coach und trägt ihn nach (Spec 008, Abschnitt 5). Ohne Oberfläche.
// Gerufen von holen.js am Ende eines Durchgangs, eines nach dem anderen.
//
// - Gefragt wird nur für Auswertungen mit `quelle: "garmin"` und `coachStand: "offen"`, nur wenn die
//   Rückmeldungen sicher geladen sind (sonst fehlten Schmerzen oder Krankheit, Planungsregel 6).
// - Höchstens zwei Fragen pro Training, auch über Neuladen und Geräte hinweg: Vor jeder Frage zählt
//   `coachVersuche` im Dokument hoch. Nach dem zweiten Fehlschlag gilt «ohne». Nie eine Schleife.
// - Nachgetragen wird nur mit `update`, nur in «auswertung/<datum>_<id>» und nur, wenn das Dokument
//   direkt davor sicher noch «offen» ist. Ein Text für ein Dokument, das inzwischen «fertig» ist,
//   wird nicht geschrieben. Nie `set`, nie `delete`, nie «plan» oder «karten».
// - Nichts aus Frage, Antwort oder Fehler kommt in die Konsole.
import { auswertungPruefen } from './auswertung.js';
import {
  coachDatenBestimmen, coachFrageBauen, coachTextPruefen, rueckmeldungFuerEinheit, schmerzenFuerCoach,
} from './coachtext.js';
import { istObjekt } from './schritt.js';
import { kennungPruefen } from './uebung.js';

/** Höchstens so viele Fragen pro Training. */
export const COACH_VERSUCHE_HOECHSTENS = 2;
/** Höchstens so viele Fragen pro Durchgang. */
export const COACH_PRO_DURCHGANG = 4;
/** Ein zweiter Versuch frühestens so lange nach dem ersten (wie das Holen). */
export const COACH_WIEDER_NACH_MS = 5 * 60 * 1000;

// Claude ist in dieser Ansicht nicht erlaubt oder nicht da: bis zum Neuladen keine Frage mehr
const GESPERRT = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);
const SCHLUESSEL_MUSTER = /^auswertung\/(\d{4}-\d{2}-\d{2})_[a-z0-9-]{1,40}$/;

/** Einträge [{ schluessel, daten }] eines Stands «da», sonst eine leere Liste. */
const eintraegeVon = (stand) => (stand?.zustand === 'da' && Array.isArray(stand.daten) ? stand.daten.filter(istObjekt) : []);

/**
 * @param {{ claude: object, mitFrist: (arbeit: Function) => Promise, jetzt: () => Date,
 *   eigene: Map, dazu: Function, melden: Function }} optionen
 *   mitFrist kommt aus holen.js (60 Sekunden, hängende Aufrufe zählen dort mit). eigene: selbst
 *   geschriebene Dokumente (Schlüssel → Dokument), geteilt mit holen.js. dazu({ schluessel, daten }):
 *   ein Dokument hat sich geändert. melden({ schluessel, zustand }): «schreibt», «fertig» oder
 *   «ohne-text», für «Dein Coach schreibt noch.» auf der Seite.
 */
export function coachFragenErstellen({
  claude, mitFrist, jetzt = () => new Date(), eigene, dazu = () => {}, melden = () => {},
}) {
  let gesperrt = false;
  // Schlüssel → Zeitpunkt der Frage in diesem Seitenleben: frühestens nach 5 Minuten wieder
  const gefragt = new Map();

  /** Meldung an die Seite. Wirft sie, kommt nur ein fester Satz in die Konsole. */
  function sicher(funktion, wert) {
    try {
      funktion(wert);
    } catch {
      console.error('CanDo: Text vom Coach lässt sich nicht anzeigen');
    }
  }

  /** Die passende Einheit im Plan: gleicher Tag und gleiche id, genau einmal. Sonst null. */
  function einheitImPlan(plan, datum, id) {
    const einheiten = istObjekt(plan) && Array.isArray(plan.einheiten) ? plan.einheiten.filter(istObjekt) : [];
    const passend = einheiten.filter((e) => e.datum === datum && kennungPruefen(e.id) === id);
    return passend.length === 1 ? passend[0] : null;
  }

  /**
   * Auswertungen, für die jetzt gefragt werden darf, die neueste zuerst, höchstens 4.
   * - stand: { heuteIso, plan, auswertungen, rueckmeldungen } wie in holen.js
   * Leer, solange Claude gesperrt ist oder die Rückmeldungen nicht sicher geladen sind.
   */
  function kandidaten(stand) {
    if (gesperrt || stand?.rueckmeldungen?.zustand !== 'da' || !Array.isArray(stand.rueckmeldungen.daten)) return [];
    const dokumente = new Map(eintraegeVon(stand.auswertungen).map((e) => [e.schluessel, e.daten]));
    for (const [schluessel, daten] of eigene) dokumente.set(schluessel, daten);
    const jetztMs = jetzt().getTime();
    const liste = [];
    for (const [schluessel, daten] of dokumente) {
      if (typeof schluessel !== 'string' || !SCHLUESSEL_MUSTER.test(schluessel)) continue;
      const zuletzt = gefragt.get(schluessel);
      if (zuletzt !== undefined && jetztMs - zuletzt < COACH_WIEDER_NACH_MS) continue;
      const geprueft = auswertungPruefen(daten, schluessel);
      if (geprueft.zustand !== 'ok') continue;
      const { auswertung } = geprueft;
      if (auswertung.quelle !== 'garmin' || auswertung.coachStand !== 'offen' || auswertung.quelleId === null) continue;
      if (auswertung.datum > stand.heuteIso) continue;
      const einheit = einheitImPlan(stand.plan?.daten, auswertung.datum, auswertung.einheitId);
      if (einheit === null) continue;
      liste.push({ schluessel, auswertung, einheit });
    }
    liste.sort((a, b) => (a.auswertung.datum === b.auswertung.datum ? (a.schluessel < b.schluessel ? 1 : -1)
      : (a.auswertung.datum < b.auswertung.datum ? 1 : -1)));
    return liste.slice(0, COACH_PRO_DURCHGANG);
  }

  /** Liest das Dokument sicher (nicht aus dem Zwischenspeicher). Ergebnis: Daten oder null. */
  async function lesen(db, schluessel) {
    const snap = await mitFrist(() => db.doc(schluessel).get());
    if (snap?.exists !== true || snap?.metadata?.fromCache === true) return null;
    try {
      const daten = snap.data();
      return istObjekt(daten) ? daten : null;
    } catch {
      return null;
    }
  }

  /** Ändert Felder, merkt sich das neue Dokument und meldet es der Seite. */
  async function aendern(db, schluessel, vorher, felder) {
    await mitFrist(() => db.doc(schluessel).update(felder));
    const nachher = { ...vorher, ...felder };
    eigene.set(schluessel, nachher);
    return nachher;
  }

  /** Noch «offen» und dasselbe Training? */
  const nochOffen = (daten, quelleId) => daten !== null && daten.coachStand === 'offen' && daten.quelleId === quelleId;

  /** Eine Frage für eine Auswertung, mit allem Lesen und Schreiben davor und danach. */
  async function einmal({ db, sample, kandidat, stand }) {
    const { schluessel, auswertung, einheit } = kandidat;
    const vorher = await lesen(db, schluessel);
    if (vorher === null) return;
    if (!nochOffen(vorher, auswertung.quelleId)) {
      // Ein anderes Gerät war schneller: das gelesene Dokument zeigen, nichts schreiben
      eigene.set(schluessel, vorher);
      sicher(dazu, { schluessel, daten: vorher });
      return;
    }
    const versuche = Number.isInteger(vorher.coachVersuche) && vorher.coachVersuche > 0 ? vorher.coachVersuche : 0;
    if (versuche >= COACH_VERSUCHE_HOECHSTENS) {
      // Schon zweimal gefragt (zum Beispiel Seite während der Frage geschlossen): nie eine dritte Frage
      sicher(dazu, { schluessel, daten: await aendern(db, schluessel, vorher, { coachStand: 'ohne' }) });
      return;
    }
    const eintraege = stand.rueckmeldungen.daten;
    const schmerzen = schmerzenFuerCoach({
      eintraege, datum: auswertung.datum, id: auswertung.einheitId, heuteIso: stand.heuteIso,
    });
    const daten = coachDatenBestimmen({
      einheit,
      auswertung,
      rueckmeldung: rueckmeldungFuerEinheit({ eintraege, datum: auswertung.datum, id: auswertung.einheitId }),
      schmerzen,
    });
    // Zuerst zählen, dann fragen: So bleibt es bei höchstens zwei Fragen, auch wenn die Seite zugeht
    const gezaehlt = await aendern(db, schluessel, vorher, { coachVersuche: versuche + 1 });
    gefragt.set(schluessel, jetzt().getTime());
    sicher(melden, { schluessel, zustand: 'schreibt' });
    let absaetze = null;
    let code = null;
    try {
      absaetze = coachTextPruefen(await sample.json(coachFrageBauen(daten), { cache: false }), { daten, schmerzen });
    } catch (fehler) {
      code = istObjekt(fehler) && typeof fehler.code === 'string' ? fehler.code : 'upstream_error';
    }
    let fertig = false;
    try {
      const danach = await lesen(db, schluessel);
      if (GESPERRT.has(code)) {
        // Claude hat nichts geschrieben: Der Versuch zählt nicht, bis zum Neuladen keine Frage mehr
        gesperrt = true;
        if (nochOffen(danach, auswertung.quelleId) && danach.coachVersuche === versuche + 1) {
          await aendern(db, schluessel, danach, { coachVersuche: versuche });
        }
      } else if (absaetze !== null) {
        if (nochOffen(danach, auswertung.quelleId)) {
          sicher(dazu, { schluessel, daten: await aendern(db, schluessel, danach, { coach: absaetze, coachStand: 'fertig' }) });
          fertig = true;
          return;
        }
        // Inzwischen «fertig» oder «ohne»: nichts schreiben, das Gelesene zeigen
        if (danach !== null) {
          eigene.set(schluessel, danach);
          sicher(dazu, { schluessel, daten: danach });
        }
      } else if (gezaehlt.coachVersuche >= COACH_VERSUCHE_HOECHSTENS && nochOffen(danach, auswertung.quelleId)) {
        // Zweiter Fehlschlag: «ohne», danach wird nie mehr gefragt
        sicher(dazu, { schluessel, daten: await aendern(db, schluessel, danach, { coachStand: 'ohne' }) });
      }
    } finally {
      // Genau eine Meldung zum Ende: mit Text «fertig», sonst «ohne-text»
      sicher(melden, { schluessel, zustand: fertig ? 'fertig' : 'ohne-text' });
    }
  }

  /**
   * Fragt für alle Kandidaten, eines nach dem anderen. Ohne «sample» (null) wird nichts gefragt und
   * nichts gezählt. Wirft nie: Ein Fehler beendet nur diese Runde, still.
   */
  async function fragen(stand) {
    const liste = kandidaten(stand);
    if (liste.length === 0 || typeof claude?.use !== 'function') return;
    try {
      const sample = await mitFrist(() => claude.use('sample'));
      if (typeof sample?.json !== 'function') return;
      const db = await mitFrist(() => claude.use('db'));
      if (!db) return;
      for (const kandidat of liste) {
        if (gesperrt) break;
        try {
          await einmal({
            db, sample, kandidat, stand,
          });
        } catch {
          // Lesen oder Schreiben ging nicht: Diese Auswertung bleibt, wie sie ist. Nichts in die Konsole.
          gefragt.set(kandidat.schluessel, jetzt().getTime());
        }
      }
    } catch {
      // claude.use antwortete nicht: still, beim nächsten Mal wieder
    }
  }

  return { kandidaten, fragen };
}
