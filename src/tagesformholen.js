// Holt Tagesform, Schlaf und die letzte Woche bei athletedata und speichert sie (Spec 009, Abschnitte
// 1, 2, 7 und 8). Ohne Oberfläche. claude, Verbindung, Uhr und Zeitgeber werden übergeben.
//
// - Was gespeichert ist, wird sofort gelesen und gemeldet, ohne Warteschlange und vor jedem Aufruf.
//   Die Seite wartet nie.
// - Gerufen werden nur drei lesende Werkzeuge, über die gemeinsame Warteschlange (athletedata.js):
//   Tagesform und Schlaf zuerst, die Woche nach den neuen Trainings. Nie zwei Aufrufe gleichzeitig.
// - Ein Satz statt Daten heisst «keine Daten», kein Fehler. Scheitert ein Teil, laufen die anderen.
// - Geschrieben wird nur «tagesform/<heute>» und «woche/<letzter Montag>», nur gültige Werte und nur,
//   wenn sich etwas geändert hat. Direkt davor wird das Dokument gelesen, ohne sichere Antwort wird
//   nichts geschrieben. Ein vorhandener Wert wird nie durch «fehlt» ersetzt, ältere Tage nie geändert.
// - Nichts aus Antworten oder Fehlern kommt in die Konsole.
import { RANG, fehlerGrund, fehlerMit, verbindungErstellen } from './athletedata.js';
import { istDatum, isoAusDatum, tageVerschieben, wocheBerechnen } from './datum.js';
import { aktivitaetenLesen, payloadIstSatz, payloadLesen } from './garmin.js';
import { planLesen } from './planspeicher.js';
import { istObjekt, istZahl } from './schritt.js';
import {
  TAGESFORM_SCHEMA, WOCHE_SCHEMA, bereitschaftLesen, geplantStunden, letzterMontag, schlafLesen, tagesformDokumentPruefen,
  tagesformZusammenfuehren, wocheDokumentPruefen, wocheStunden,
} from './tagesform.js';

/** Die drei Werkzeuge der Tagesform. Alle drei lesen nur. */
export const WERKZEUGE_TAGESFORM = Object.freeze({
  bereitschaft: 'get_readiness_today',
  schlaf: 'get_sleep',
  liste: 'garmin_get_activities',
});
/** Gibt es für heute schon eine Tagesform, wird frühestens so lange nach dem letzten Versuch wieder geholt. */
export const MIT_TAGESFORM_NACH_MS = 60 * 60 * 1000;
/** Ohne Tagesform von heute (oder solange der Schlaf noch abgleicht): frühestens nach 5 Minuten. */
export const OHNE_TAGESFORM_NACH_MS = 5 * 60 * 1000;
/** Die Woche am Montag und Dienstag: frühestens nach 60 Minuten wieder. Ohne Dokument nach 5 Minuten. */
export const WOCHE_NEU_NACH_MS = 60 * 60 * 1000;
/** So lange darf das erste Lesen aus dem Datenspeicher dauern. */
export const LESEN_FRIST_MS = 10000;
/** So viele Nächte fragt «get_sleep». */
export const SCHLAF_TAGE = 2;
/** So viele Trainings verlangt die Liste der Woche höchstens. */
export const WOCHE_HOECHSTENS = 50;

export const tagesformSchluessel = (datum) => `tagesform/${datum}`;
export const wocheSchluessel = (montag) => `woche/${montag}`;

/** Zeitpunkt aus «stand» in Millisekunden, höchstens jetzt (eine Uhr im Voraus sperrt nichts). */
function standMs(stand, jetztMs) {
  const ms = typeof stand === 'string' ? Date.parse(stand) : Number.NaN;
  return Number.isFinite(ms) ? Math.min(ms, jetztMs) : null;
}

/** Der spätere von zwei Zeitpunkten, null wenn beide fehlen. */
const spaeter = (a, b) => (a === null ? b : b === null ? a : Math.max(a, b));

/** Gibt es von heute einen Messwert (Tagesform, HRV oder Ruhepuls)? Nur Schlaf zählt nicht. */
const mitMessung = (tagesform) => istObjekt(tagesform) && (istZahl(tagesform.wert) || istObjekt(tagesform.hrv) || istObjekt(tagesform.ruhepuls));

const ohneStand = (dokument) => {
  if (!istObjekt(dokument)) return null;
  const { stand, ...rest } = dokument;
  return rest;
};

/**
 * @param {{ claude: object, verbindung?: object, zeitgeber?: object, jetzt?: () => Date,
 *   lage: () => { heuteIso: string, wocheBereit?: boolean }, melden?: (stand: object) => void }} optionen
 *   lage().wocheBereit: Plan und Auswertungen der Woche haben geantwortet (das Holen der Trainings hatte
 *   seine Chance). Erst dann kommt die Woche dran.
 *   melden({ heuteIso, tagesform, woche, lage, fehler }): tagesform und woche sind geprüfte Dokumente
 *   von heute bzw. der letzten Woche oder null. lage: 'laden', 'da', 'keine' (Antwort ohne Daten von
 *   heute) oder 'fehler'. fehler: null, 'verbindung', 'erlaubnis' oder 'allgemein'.
 * @returns {{ versuchen: () => Promise<void> }} beim Öffnen und beim Zurückkehren rufen, nie in einer Schleife.
 */
export function tagesformHolenErstellen({
  claude, zeitgeber = globalThis, verbindung = verbindungErstellen({ claude, zeitgeber }), jetzt = () => new Date(), lage,
  melden = () => {},
}) {
  // Zustand eines Tages. Am neuen Tag gibt es einen neuen, der alte gilt nicht mehr.
  let tag = null;

  function neuerTag(heuteIso) {
    tag = {
      heuteIso,
      montag: letzterMontag(heuteIso),
      tagesform: null,
      woche: null,
      tagesformZuNeu: false,
      wocheZuNeu: false,
      lage: 'laden',
      fehlerTagesform: null,
      fehlerWoche: null,
      versuchTagesform: null,
      versuchWoche: null,
      schlafLaeuft: false,
      tagesformWartet: false,
      wocheWartet: false,
    };
    tag.gelesen = gespeichertLesen(tag);
  }

  /** Meldung an die Seite, nur für den Tag, der gerade gilt. Wirft sie, nur ein fester Satz in die Konsole. */
  function meldenFuer(z) {
    if (z !== tag) return;
    try {
      // Mit einem Messwert von heute heisst es immer «da», auch wenn das letzte Holen scheiterte
      melden({
        heuteIso: z.heuteIso,
        tagesform: z.tagesform,
        woche: z.woche,
        lage: mitMessung(z.tagesform) ? 'da' : z.lage,
        fehler: z.fehlerTagesform ?? z.fehlerWoche,
      });
    } catch {
      console.error('CanDo: Tagesform lässt sich nicht anzeigen');
    }
  }

  /** Arbeit mit eigener Frist, ohne die Warteschlange zu sperren (nur fürs erste Lesen). */
  function mitLesefrist(arbeit) {
    return new Promise((ja, nein) => {
      const uhr = zeitgeber.setTimeout(() => nein(fehlerMit('frist')), LESEN_FRIST_MS);
      Promise.resolve().then(arbeit).then((wert) => {
        zeitgeber.clearTimeout(uhr);
        ja(wert);
      }, (fehler) => {
        zeitgeber.clearTimeout(uhr);
        nein(fehler);
      });
    });
  }

  /**
   * Ein Dokument lesen: { zustand: 'da', daten } oder { zustand: 'fehlt' }. Wirft ohne Datenspeicher und
   * wenn es nur im Zwischenspeicher fehlt (dann ist nicht sicher, dass es fehlt).
   */
  async function dokumentLesen(schluessel, frist) {
    if (typeof claude?.use !== 'function') throw fehlerMit('kein_db');
    const db = await frist(() => claude.use('db'));
    if (!db) throw fehlerMit('kein_db');
    const snap = await frist(() => db.doc(schluessel).get());
    if (snap?.exists === true) return { zustand: 'da', daten: snap.data(), db };
    if (snap?.exists === false && snap?.metadata?.fromCache !== true) return { zustand: 'fehlt', db };
    throw fehlerMit('unsicher');
  }

  /** Das Gespeicherte von heute und der letzten Woche, sofort gemeldet. Wirft nie. */
  async function gespeichertLesen(z) {
    try {
      const antwort = await dokumentLesen(tagesformSchluessel(z.heuteIso), mitLesefrist);
      if (antwort.zustand === 'da') {
        const geprueft = tagesformDokumentPruefen(antwort.daten, z.heuteIso);
        if (geprueft.zustand === 'ok') z.tagesform = geprueft.tagesform;
        z.tagesformZuNeu = geprueft.zustand === 'zu-neu';
      }
    } catch {
      // Dann bleibt es beim Holen. Gelesen wird direkt vor dem Schreiben nochmals.
    }
    try {
      const antwort = await dokumentLesen(wocheSchluessel(z.montag), mitLesefrist);
      if (antwort.zustand === 'da') {
        const geprueft = wocheDokumentPruefen(antwort.daten, z.montag);
        if (geprueft.zustand === 'ok') z.woche = geprueft.woche;
        z.wocheZuNeu = geprueft.zustand === 'zu-neu';
      }
    } catch {
      // wie oben
    }
    meldenFuer(z);
  }

  /** Muss die Tagesform jetzt geholt werden? 60 Minuten mit Wert von heute, sonst 5 Minuten. */
  function tagesformFaellig(z) {
    const jetztMs = jetzt().getTime();
    const basis = spaeter(z.versuchTagesform, standMs(z.tagesform?.stand, jetztMs));
    if (basis === null) return true;
    const mitWert = istZahl(z.tagesform?.wert) && !z.schlafLaeuft;
    return jetztMs - basis >= (mitWert ? MIT_TAGESFORM_NACH_MS : OHNE_TAGESFORM_NACH_MS);
  }

  /** Muss die Woche jetzt geholt werden? Ohne Dokument ja, mit nur am Montag und Dienstag. */
  function wocheFaellig(z) {
    if (z.wocheZuNeu) return false;
    const jetztMs = jetzt().getTime();
    const basis = spaeter(z.versuchWoche, standMs(z.woche?.stand, jetztMs));
    if (z.woche === null) return basis === null || jetztMs - basis >= OHNE_TAGESFORM_NACH_MS;
    const woche = wocheBerechnen(z.heuteIso);
    if (z.heuteIso !== woche[0].iso && z.heuteIso !== woche[1].iso) return false;
    return basis === null || jetztMs - basis >= WOCHE_NEU_NACH_MS;
  }

  /** Ein Werkzeug rufen. Satz statt Daten: null. Sonst die Antwort als Objekt, unlesbar ist ein Fehler. */
  async function rufen(mcp, werkzeug, eingabe) {
    const antwort = await verbindung.rufenRoh(mcp, werkzeug, eingabe);
    if (payloadIstSatz(antwort)) return null;
    const payload = payloadLesen(antwort);
    if (payload === null) throw fehlerMit('unlesbar');
    return payload;
  }

  /**
   * Lesen direkt vor dem Schreiben, in der Warteschlange: { alt, db } wenn sicher, sonst null.
   * alt ist das geprüfte Dokument oder null, wenn es sicher keines gibt. Ein Dokument mit höherem schema
   * oder eines, das sich nicht lesen lässt, wird nie überschrieben: dann null.
   */
  async function vorDemSchreiben(schluessel, pruefen) {
    try {
      const antwort = await dokumentLesen(schluessel, verbindung.mitFrist);
      if (antwort.zustand === 'fehlt') return { alt: null, db: antwort.db };
      const geprueft = pruefen(antwort.daten);
      return geprueft.zustand === 'ok' ? { alt: geprueft, db: antwort.db } : null;
    } catch {
      return null;
    }
  }

  /** Neue Werte speichern und zeigen. Nur für heute, nie für einen anderen Tag. */
  async function tagesformSpeichern(z, neu) {
    // Gezeigt werden die neuen Werte auch dann, wenn das Speichern nicht geht
    const zeigen = (basis) => {
      z.tagesform = { ...tagesformZusammenfuehren(basis, neu, z.heuteIso).dokument, ...(basis?.stand ? { stand: basis.stand } : {}) };
    };
    const bisher = z.tagesform;
    zeigen(bisher);
    if (z.tagesformZuNeu) return;
    const schluessel = tagesformSchluessel(z.heuteIso);
    const vorher = await vorDemSchreiben(schluessel, (daten) => tagesformDokumentPruefen(daten, z.heuteIso));
    if (vorher === null) return;
    // Gespeichert (vielleicht von einem anderen Gerät) gilt vor dem Gemerkten; ohne Dokument das Gemerkte
    const basis = vorher.alt?.tagesform ?? bisher;
    const { dokument, geaendert } = tagesformZusammenfuehren(vorher.alt?.tagesform ?? null, { ...ohneStand(basis), ...neu }, z.heuteIso);
    zeigen(basis);
    // Ältere Tage werden nie geändert: Ist inzwischen Mitternacht vorbei, wird nichts geschrieben
    if (!geaendert || isoAusDatum(jetzt()) !== z.heuteIso) return;
    const stand = jetzt().toISOString();
    try {
      await verbindung.mitFrist(() => vorher.db.doc(schluessel).set({ schema: TAGESFORM_SCHEMA, ...dokument, stand }));
      z.tagesform = { ...dokument, stand };
    } catch {
      // Nicht gespeichert: Beim nächsten Versuch wieder
    }
  }

  /** Tagesform und Schlaf holen (Rang 1). Wirft nie nach aussen, ausser bei einem Fehler im Code. */
  async function tagesformArbeit(z) {
    await z.gelesen;
    if (z !== tag) return;
    if (!tagesformFaellig(z)) {
      if (z.lage === 'laden') z.lage = 'keine';
      meldenFuer(z);
      return;
    }
    z.versuchTagesform = jetzt().getTime();
    const neu = {};
    let fehler = null;
    let lageNeu = 'keine';
    let mcp = null;
    try {
      mcp = await verbindung.mcpHolen();
    } catch (f) {
      fehler = f;
    }
    if (mcp !== null) {
      try {
        const gelesen = await rufen(mcp, WERKZEUGE_TAGESFORM.bereitschaft, {});
        const tagesform = gelesen === null ? null : bereitschaftLesen(gelesen);
        if (gelesen !== null && tagesform === null) throw fehlerMit('unlesbar');
        // Nur von heute: eine Tagesform von gestern wird nie gezeigt und nie gespeichert
        if (tagesform?.datum === z.heuteIso) {
          lageNeu = 'da';
          for (const feld of ['wert', 'hrv', 'ruhepuls']) if (tagesform[feld] !== undefined) neu[feld] = tagesform[feld];
        }
      } catch (f) {
        fehler = f;
      }
      // Scheitert die Tagesform, kommt der Schlaf trotzdem
      try {
        const gelesen = await rufen(mcp, WERKZEUGE_TAGESFORM.schlaf, { days: SCHLAF_TAGE });
        const schlaf = gelesen === null ? null : schlafLesen(gelesen, z.heuteIso);
        z.schlafLaeuft = schlaf?.laeuft === true;
        if (schlaf) neu.schlaf = schlaf.wert === undefined ? { min: schlaf.min } : { min: schlaf.min, wert: schlaf.wert };
      } catch {
        // Ohne Schlaf bleibt der gespeicherte Schlaf stehen. Der Kopf zeigt dafür keinen Fehler.
      }
    }
    z.lage = fehler === null ? lageNeu : 'fehler';
    z.fehlerTagesform = fehler === null ? null : fehlerGrund(fehler);
    if (Object.keys(neu).length > 0) await tagesformSpeichern(z, neu);
    meldenFuer(z);
  }

  /** Geplante Stunden der letzten Woche: Zahl, null (kein Plan) oder undefined (unklar). */
  async function geplantLesen(montag) {
    try {
      const antwort = await verbindung.mitFrist(() => planLesen(claude, `plan/${montag}`));
      return antwort.zustand === 'da' ? geplantStunden(antwort.daten, montag) : null;
    } catch {
      return undefined;
    }
  }

  /** Die letzte Woche holen (Rang 3, nach den neuen Trainings). */
  async function wocheArbeit(z) {
    await z.gelesen;
    if (z !== tag || !wocheFaellig(z)) return;
    z.versuchWoche = jetzt().getTime();
    const { montag } = z;
    try {
      const mcp = await verbindung.mcpHolen();
      const gelesen = await rufen(mcp, WERKZEUGE_TAGESFORM.liste, {
        start_date: montag, end_date: tageVerschieben(montag, 6), limit: WOCHE_HOECHSTENS,
      });
      z.fehlerWoche = null;
      // Ein Satz heisst «keine Trainings». Er ersetzt nie einen gespeicherten Wert (auch nicht in wocheSpeichern).
      if (gelesen === null && z.woche !== null) return;
      let stunden = 0;
      if (gelesen !== null) {
        const liste = aktivitaetenLesen(gelesen);
        if (liste === null) throw fehlerMit('unlesbar');
        stunden = wocheStunden(liste, montag);
      }
      const geplant = await geplantLesen(montag);
      await wocheSpeichern(z, { stunden, geplant, satz: gelesen === null });
    } catch (f) {
      z.fehlerWoche = fehlerGrund(f);
    } finally {
      meldenFuer(z);
    }
  }

  /**
   * Die Woche speichern und zeigen. geplant: Zahl, null oder undefined; ohne Zahl bleibt der alte Plan.
   * satz: Die Liste kam als Satz (0 Stunden). Dann wird nur gespeichert, wo es sicher noch nichts gibt.
   */
  async function wocheSpeichern(z, { stunden, geplant, satz }) {
    const zusammen = (alt) => {
      const dokument = { montag: z.montag, stunden };
      const geplantNeu = istZahl(geplant) ? geplant : alt?.geplantStunden;
      if (istZahl(geplantNeu)) dokument.geplantStunden = geplantNeu;
      return dokument;
    };
    z.woche = { ...zusammen(z.woche), ...(z.woche?.stand ? { stand: z.woche.stand } : {}) };
    if (z.wocheZuNeu) return;
    const schluessel = wocheSchluessel(z.montag);
    const vorher = await vorDemSchreiben(schluessel, (daten) => wocheDokumentPruefen(daten, z.montag));
    if (vorher === null) return;
    const alt = vorher.alt?.woche ?? null;
    if (satz && alt !== null) {
      z.woche = alt;
      return;
    }
    const dokument = zusammen(alt);
    const unveraendert = JSON.stringify(ohneStand(alt)) === JSON.stringify(dokument);
    // Nur das Dokument der letzten Woche von heute: Hat inzwischen eine neue Woche begonnen, nichts schreiben
    if (unveraendert || letzterMontag(isoAusDatum(jetzt())) !== z.montag) return;
    const stand = jetzt().toISOString();
    try {
      await verbindung.mitFrist(() => vorher.db.doc(schluessel).set({ schema: WOCHE_SCHEMA, ...dokument, stand }));
      z.woche = { ...dokument, stand };
    } catch {
      // Nicht gespeichert: Beim nächsten Versuch wieder
    }
  }

  /** Arbeit einreihen, solange für diesen Teil keine wartet. Fehler im Code: nur ein fester Satz. */
  function einreihen(z, merker, rang, arbeit) {
    if (z[merker]) return Promise.resolve();
    z[merker] = true;
    return verbindung.exklusiv(rang, () => arbeit(z)).catch(() => {
      console.error('CanDo: Tagesform lässt sich nicht holen');
    }).finally(() => {
      z[merker] = false;
    });
  }

  /** Beim Öffnen und beim Zurückkehren. Am neuen Tag gilt alles Alte nicht mehr. */
  function versuchen() {
    let stand;
    try {
      stand = lage();
    } catch {
      return Promise.resolve();
    }
    if (!istDatum(stand?.heuteIso)) return Promise.resolve();
    if (tag === null || tag.heuteIso !== stand.heuteIso) {
      neuerTag(stand.heuteIso);
      meldenFuer(tag);
    }
    const z = tag;
    const arbeiten = [];
    // Bevor das Gespeicherte gelesen ist, entscheidet die Arbeit selbst, ob sie holt
    if (z.versuchTagesform === null || tagesformFaellig(z)) arbeiten.push(einreihen(z, 'tagesformWartet', RANG.tagesform, tagesformArbeit));
    if (stand.wocheBereit === true && (z.versuchWoche === null || wocheFaellig(z))) {
      arbeiten.push(einreihen(z, 'wocheWartet', RANG.woche, wocheArbeit));
    }
    return Promise.all(arbeiten).then(() => {});
  }

  return { versuchen };
}
