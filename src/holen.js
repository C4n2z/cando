// Holt neue Trainings bei Garmin und speichert sie als Auswertung (Spec 008, Abschnitte 1, 2 und 4).
// Ohne Oberfläche. Uhr, Zeitgeber und claude werden übergeben, damit Tests sie nachbauen können.
//
// - Gerufen werden nur drei lesende Werkzeuge von athletedata, eines nach dem anderen, jedes mit
//   einer Frist von 60 Sekunden. Nie zwei Aufrufe gleichzeitig, nie eine Schleife. Meldet ein Aufruf
//   «retryable», wird er genau einmal wiederholt, nach höchstens 10 Sekunden.
// - Geschrieben wird nur «auswertung/<datum>_<id>», nur neu (set) und nur, wenn direkt davor sicher
//   feststeht, dass es dort noch kein Dokument gibt. Nie überschreiben, nie löschen, nie «plan» oder
//   «karten».
// - Nichts aus Antworten oder Fehlern kommt in die Konsole.
import { auswertungPruefen } from './auswertung.js';
import { coachFragenErstellen } from './coachfragen.js';
import { istDatum } from './datum.js';
import {
  abtastSekunden, aktivitaetenLesen, artAusDetail, auswertungBauen, detailBrauchbar, MINDESTDAUER_SEK, payloadIstSatz, payloadLesen,
  spaziergang, verlaufLesen, verlaufStatus,
} from './garmin.js';
import { rueckmeldungPruefen } from './rueckmeldung.js';
import { istObjekt } from './schritt.js';
import {
  heuteOderGesternOffen, offeneEinheiten, verwendeteIds, zuordnen,
} from './zuordnung.js';

/** Name des Connectors, wie ihn Claude zeigt. */
export const ATHLETEDATA = 'athletedata';
/** Die drei Werkzeuge, die CanDo rufen darf. Alle drei lesen nur. */
export const WERKZEUGE = Object.freeze({
  liste: 'garmin_get_activities',
  detail: 'get_activity_detail',
  verlauf: 'get_activity_stream',
});
/** Frist pro Aufruf. Danach zählt er als Fehler. */
export const FRIST_MS = 60 * 1000;
/** Frühestens so lange nach dem letzten Versuch wird wieder geholt (ausser mit «Nochmals versuchen»). */
export const NEU_HOLEN_NACH_MS = 5 * 60 * 1000;
/** Höchstens so viele Trainings pro Durchgang. */
export const HOECHSTENS_TRAININGS = 4;
/** Dauert das Holen länger, meldet es «holt» (dann steht der Satz auf der Seite, Teil 8-4). */
export const HOLT_MELDEN_NACH_MS = 1000;
/** So viele Trainings verlangt die Liste höchstens. */
export const LISTE_HOECHSTENS = 50;

// Fehlercodes nach Spec 008, Abschnitt 6. Alles andere, auch die Frist, ist «allgemein».
const VERBINDUNG = new Set(['kein_mcp', 'server_not_connected', 'needs_reauth', 'selection_required']);
// not_in_manifest: Das Werkzeug ist für CanDo nicht angemeldet, auch das heisst «nicht erlaubt»
const ERLAUBNIS = new Set(['not_granted', 'approval_required', 'consent_required', 'blocked_by_policy', 'not_in_manifest']);

/** Grund eines Fehlers: 'verbindung', 'erlaubnis' oder 'allgemein'. Liest nur den Code, nie die Meldung. */
export function fehlerGrund(fehler) {
  const code = istObjekt(fehler) && typeof fehler.code === 'string' ? fehler.code : '';
  if (VERBINDUNG.has(code)) return 'verbindung';
  if (ERLAUBNIS.has(code)) return 'erlaubnis';
  return 'allgemein';
}

/** Wartezeit vor der einen Wiederholung, wenn der Fehler keine nennt. */
export const WIEDERHOLEN_MS = 2000;
/** Länger wird vor der Wiederholung nie gewartet. */
export const WIEDERHOLEN_HOECHSTENS_MS = 10000;

/** Wartezeit vor der Wiederholung: retryAfterMs (Zahl ab 0), sonst 2 Sekunden, höchstens 10 Sekunden. */
export function wiederholenNachMs(fehler) {
  const wunsch = istObjekt(fehler) ? fehler.retryAfterMs : undefined;
  const ms = typeof wunsch === 'number' && Number.isFinite(wunsch) && wunsch >= 0 ? wunsch : WIEDERHOLEN_MS;
  return Math.min(ms, WIEDERHOLEN_HOECHSTENS_MS);
}

const SCHLUESSEL_MUSTER = /^auswertung\/(\d{4}-\d{2}-\d{2})_[a-z0-9-]{1,40}$/;

/** true für genau «auswertung/<JJJJ-MM-TT>_<id>» mit gültigem Datum und gültiger id. */
export function auswertungZumSchreiben(schluessel) {
  const treffer = typeof schluessel === 'string' ? SCHLUESSEL_MUSTER.exec(schluessel) : null;
  return treffer !== null && istDatum(treffer[1]);
}

/** Fehler mit Code, ohne Inhalte aus einer Antwort. */
const fehlerMit = (code) => ({ code });

/** Ruft eine Funktion der Seite auf. Wirft sie, kommt nur ein fester Satz in die Konsole. */
function sicher(funktion, wert) {
  try {
    funktion?.(wert);
  } catch {
    console.error('CanDo: Neue Trainings lassen sich nicht anzeigen');
  }
}

/**
 * Was die App zum Holen braucht.
 * - claude: mit use("mcp") und use("db"). Ohne claude gilt Garmin als nicht verbunden.
 * - zeitgeber: setTimeout und clearTimeout. jetzt: () => Date.
 * - lage(): { heuteIso, plan, auswertungen, rueckmeldungen }. plan, auswertungen und rueckmeldungen
 *   sind Stände wie in app.js ({ zustand: 'da', daten } oder anderes), alle für die gezeigte Woche.
 * - dazu({ schluessel, daten }): ein Dokument ist neu gespeichert (oder lag schon da).
 * - melden(stand): { zustand: 'holt' } (dauert länger als eine Sekunde), { zustand: 'still' } oder
 *   { zustand: 'fehler', grund } (nur wenn heute oder gestern eine Einheit ohne Auswertung ist).
 * @returns {{ versuchen: (optionen?: { sofort?: boolean }) => Promise<void> }}
 *   versuchen() startet einen Durchgang, wenn keiner läuft und der letzte mindestens 5 Minuten her ist.
 *   Mit «sofort» (nach «Nochmals versuchen») auch früher, und «holt» kommt gleich.
 */
export function holenErstellen({
  claude, zeitgeber = globalThis, jetzt = () => new Date(), lage, dazu = () => {}, melden = () => {}, coachMelden = () => {},
}) {
  let laeuft = false;
  let letzterVersuch = null;
  // versuchen() kam, während ein Durchgang lief oder ein Aufruf hing (zum Beispiel, weil gerade die
  // Rückmeldungen ankamen): Danach gibt es genau einen weiteren Versuch, nie eine Schleife.
  let nachholen = false;
  // Aufrufe, deren Frist abgelaufen ist, die aber noch nicht geantwortet haben: Solange einer offen ist,
  // beginnt kein neuer Durchgang. So laufen nie zwei Aufrufe gleichzeitig.
  let haengend = 0;
  // Selbst geschriebene Dokumente (Schlüssel → Dokument) und Trainings ohne passende Einheit.
  // Beides gilt bis zum Neuladen.
  const eigene = new Map();
  const ohneEinheit = new Set();
  // Tage mit mehr als 4 Trainings: Sie werden nicht geholt (siehe ganzeTage), bis zum Neuladen.
  const zuVoll = new Set();
  // Text vom Coach (8-3): eigenes Modul, es teilt die Frist und die selbst geschriebenen Dokumente
  const coach = coachFragenErstellen({
    claude, mitFrist: (arbeit) => mitFrist(arbeit), jetzt, eigene, dazu: (eintrag) => sicher(dazu, eintrag), melden: coachMelden,
  });

  /**
   * Höchstens 4 Trainings, aber nur ganze Tage, das neueste zuerst. Sonst könnte das passende Training
   * eines Tages fehlen und ein anderes bekäme die Einheit für immer. Ein Tag mit mehr als 4 Trainings
   * wird ausgelassen und bleibt ohne Auswertung (siehe PR, offene Punkte).
   */
  function ganzeTage(neuesteZuerst) {
    const proTag = new Map();
    for (const a of neuesteZuerst) proTag.set(a.datum, [...(proTag.get(a.datum) ?? []), a]);
    const gewaehlt = [];
    for (const [tag, trainings] of proTag) {
      if (trainings.length > HOECHSTENS_TRAININGS) {
        zuVoll.add(tag);
        continue;
      }
      if (gewaehlt.length + trainings.length > HOECHSTENS_TRAININGS) break;
      gewaehlt.push(...trainings);
    }
    return gewaehlt;
  }

  /** Arbeit mit Frist. Antwortet sie zu spät, zählt sie noch als offen, bis sie antwortet. */
  function mitFrist(arbeit) {
    return new Promise((ja, nein) => {
      let vorbei = false;
      const uhr = zeitgeber.setTimeout(() => {
        if (vorbei) return;
        vorbei = true;
        haengend += 1;
        nein(fehlerMit('frist'));
      }, FRIST_MS);
      const ende = (tun) => (wert) => {
        if (vorbei) {
          haengend -= 1;
          nachholenWennGewuenscht();
          return;
        }
        vorbei = true;
        zeitgeber.clearTimeout(uhr);
        tun(wert);
      };
      Promise.resolve().then(arbeit).then(ende(ja), ende(nein));
    });
  }

  /**
   * Der Stand jetzt, nicht der vom Anfang des Durchgangs: Plan, Auswertungen und Rückmeldungen kommen
   * aus lage(), wenn sie dort geladen sind, sonst gilt der alte Teil weiter. Gehört lage() inzwischen
   * zu einem anderen Tag (oder einer anderen Woche), bleibt der ganze alte Stand: nichts vermischen.
   */
  function frischerStand(stand) {
    let neu;
    try {
      neu = lage();
    } catch {
      return stand;
    }
    if (!istObjekt(neu) || neu.heuteIso !== stand.heuteIso) return stand;
    const geladen = (teil) => teil?.zustand === 'da' && Array.isArray(teil.daten);
    return {
      ...stand,
      plan: neu.plan?.zustand === 'da' ? neu.plan : stand.plan,
      auswertungen: geladen(neu.auswertungen) ? neu.auswertungen : stand.auswertungen,
      rueckmeldungen: geladen(neu.rueckmeldungen) ? neu.rueckmeldungen : stand.rueckmeldungen,
    };
  }

  /**
   * Ein Werkzeug von athletedata rufen, die ganze Antwort. Meldet callTool «retryable: true», gibt es
   * genau eine Wiederholung (nach wiederholenNachMs). Fehler behalten nur ihren Code.
   */
  async function rufenRoh(mcp, werkzeug, eingabe) {
    const aufruf = () => mitFrist(() => mcp.callTool(ATHLETEDATA, werkzeug, eingabe, { cache: false }));
    try {
      try {
        return await aufruf();
      } catch (fehler) {
        // Die eigene Frist ist nie «retryable»: Dann hängt der Aufruf vielleicht noch
        if (!istObjekt(fehler) || fehler.retryable !== true) throw fehler;
        await new Promise((weiter) => { zeitgeber.setTimeout(weiter, wiederholenNachMs(fehler)); });
        return await aufruf();
      }
    } catch (fehler) {
      throw fehlerMit(istObjekt(fehler) && typeof fehler.code === 'string' ? fehler.code : 'upstream_error');
    }
  }

  /** Ein Werkzeug von athletedata rufen, Antwort als payload (oder null). */
  async function rufen(mcp, werkzeug, eingabe) {
    return payloadLesen(await rufenRoh(mcp, werkzeug, eingabe));
  }

  /**
   * Was hat Can gemacht? Laut Feedback das Ausweichtraining: Titel und Ziel von dort. Hat die Einheit
   * ein Ausweichtraining, aber noch kein lesbares Feedback, ist es nicht sicher: dann ohne Ziel
   * (`zielSicher` false), denn ein falsches Ziel bliebe für immer in der Auswertung.
   */
  function gemachtVon(offen, rueckmeldungen) {
    const hatAusweich = istObjekt(offen.einheit.ausweich);
    if (rueckmeldungen?.zustand !== 'da' || !Array.isArray(rueckmeldungen.daten)) return { gemacht: offen.einheit, zielSicher: !hatAusweich };
    const eintrag = rueckmeldungen.daten.filter(istObjekt).filter((e) => e.schluessel === `rueckmeldung/${offen.datum}_${offen.id}`).at(-1);
    const geprueft = eintrag ? rueckmeldungPruefen(eintrag.daten) : null;
    if (geprueft?.zustand !== 'ok') return { gemacht: offen.einheit, zielSicher: !hatAusweich };
    const ausweich = geprueft.rueckmeldung.ausweich === true && hatAusweich;
    return { gemacht: ausweich ? offen.einheit.ausweich : offen.einheit, zielSicher: true };
  }

  /**
   * Schreibt das Dokument nur, wenn es unter dem Schlüssel sicher noch keins gibt. Gibt es eins, meldet
   * es dieses (zum Beispiel von einem anderen Gerät). Ohne sichere Antwort: nichts.
   */
  async function speichern(schluessel, dokument) {
    if (!auswertungZumSchreiben(schluessel)) return;
    const db = await mitFrist(() => claude.use('db'));
    if (!db) throw fehlerMit('kein_db');
    const vorher = await mitFrist(() => db.doc(schluessel).get());
    if (vorher?.exists === true) {
      let daten = null;
      try {
        daten = vorher.data();
      } catch {
        daten = null;
      }
      if (istObjekt(daten)) {
        eigene.set(schluessel, daten);
        sicher(dazu, { schluessel, daten });
      }
      return;
    }
    // Nur «gibt es sicher nicht» erlaubt das Schreiben: nicht aus dem Zwischenspeicher, nicht unklar
    if (vorher?.exists !== false || vorher?.metadata?.fromCache === true) return;
    await mitFrist(() => db.doc(schluessel).set(dokument));
    eigene.set(schluessel, dokument);
    sicher(dazu, { schluessel, daten: dokument });
  }

  /** Holt, ordnet zu und speichert. Wirft beim ersten Fehler, dann hört der Durchgang auf. */
  async function garminHolen(offene, stand) {
    if (typeof claude?.use !== 'function') throw fehlerMit('kein_mcp');
    const mcp = await mitFrist(() => claude.use('mcp'));
    if (!mcp || typeof mcp.callTool !== 'function') throw fehlerMit('kein_mcp');
    const tage = offene.map((o) => o.datum).sort();
    const antwortListe = await rufenRoh(mcp, WERKZEUGE.liste, {
      start_date: tage[0], end_date: tage.at(-1), limit: LISTE_HOECHSTENS,
    });
    // Ein Satz statt einer Liste heisst: Im Zeitraum gibt es kein Training. Das ist kein Fehler.
    if (payloadIstSatz(antwortListe)) return;
    const liste = aktivitaetenLesen(payloadLesen(antwortListe));
    if (liste === null) throw fehlerMit('unlesbar');
    const offeneTage = new Set(tage);
    const verwendet = verwendeteIds(stand.auswertungen, eigene);
    const kandidaten = ganzeTage(liste
      // Spaziergänge und Wanderungen fallen vorher weg: Sie zählen nicht zu den 4 und werden nie einzeln abgefragt
      .filter((a) => !spaziergang(a) && offeneTage.has(a.datum) && !zuVoll.has(a.datum) && a.dauerSek >= MINDESTDAUER_SEK && !verwendet.has(a.id) && !ohneEinheit.has(a.id))
      .sort((a, b) => b.start - a.start || (a.id < b.id ? 1 : -1)));
    if (kandidaten.length === 0) return;

    const details = new Map();
    const trainings = [];
    for (const aktivitaet of kandidaten) {
      const detail = await rufen(mcp, WERKZEUGE.detail, { source_activity_id: aktivitaet.id, source: 'garmin' });
      // Ohne brauchbare Einzelansicht hört der Durchgang auf, nichts wird gespeichert und das Training
      // kommt nicht zu «ohneEinheit»: Beim nächsten Mal wird es wieder versucht. Nur dieses Training
      // auszulassen ginge nicht, sonst bekäme ein anderes desselben Tages die Einheit für immer.
      if (!detailBrauchbar(detail)) throw fehlerMit('detail');
      details.set(aktivitaet.id, detail);
      trainings.push({ ...aktivitaet, art: artAusDetail(detail, aktivitaet) });
    }
    const paare = zuordnen(trainings, offene);
    const zugeordnet = new Set(paare.map((p) => p.training.id));
    for (const training of trainings) if (!zugeordnet.has(training.id)) ohneEinheit.add(training.id);

    // Das neueste zuerst, eines nach dem anderen
    paare.sort((a, b) => b.training.start - a.training.start);
    for (const { training, einheit } of paare) {
      const lauf = training.art === 'lauf';
      const abstandSek = abtastSekunden(training.dauerSek);
      const antwort = await rufen(mcp, WERKZEUGE.verlauf, {
        source_activity_id: training.id, source: 'garmin', channels: lauf ? 'hr,velocity,lat,lng' : 'hr', sample_seconds: abstandSek,
      });
      // Geht der Verlauf gerade nicht, wird nicht gespeichert: sonst bliebe die Auswertung für immer ohne
      if (verlaufStatus(antwort) === 'fehler') throw fehlerMit('verlauf');
      // Rückmeldungen frisch: Ist das Feedback inzwischen da, steht das Ziel des Ausweichtrainings drin
      const { gemacht, zielSicher } = gemachtVon(einheit, frischerStand(stand).rueckmeldungen);
      const dokument = auswertungBauen({
        einheit: { ...einheit.einheit, datum: einheit.datum, id: einheit.id },
        gemacht,
        aktivitaet: training,
        detail: details.get(training.id),
        art: training.art,
        teile: verlaufLesen(antwort, { lauf, abstandSek }),
        jetzt: jetzt(),
      });
      if (!zielSicher) delete dokument.ziel;
      if (auswertungPruefen(dokument, einheit.schluessel).zustand !== 'ok') {
        ohneEinheit.add(training.id);
        continue;
      }
      await speichern(einheit.schluessel, dokument);
    }
  }

  /** Holen bei Garmin mit «holt» nach einer Sekunde und der Meldung am Ende. Wirft nie. */
  async function garminTeil(offene, stand, sofort) {
    letzterVersuch = jetzt().getTime();
    let uhr = null;
    try {
      if (sofort) sicher(melden, { zustand: 'holt' });
      else uhr = zeitgeber.setTimeout(() => sicher(melden, { zustand: 'holt' }), HOLT_MELDEN_NACH_MS);
      try {
        await garminHolen(offene, stand);
        sicher(melden, { zustand: 'still' });
      } catch (fehler) {
        const zeigen = heuteOderGesternOffen(offene, stand.heuteIso);
        sicher(melden, zeigen ? { zustand: 'fehler', grund: fehlerGrund(fehler) } : { zustand: 'still' });
      }
    } finally {
      if (uhr !== null) zeitgeber.clearTimeout(uhr);
    }
  }

  /**
   * Ein Durchgang: zuerst holen (nur wenn «garminErlaubt»), danach im selben Durchgang die Texte vom
   * Coach (8-3). Fehlt nichts und ist kein Text offen, gibt es keinen Aufruf. Das zählt auch nicht
   * als Versuch. Solange er läuft, beginnt kein zweiter.
   */
  async function durchgang(stand, sofort, garminErlaubt) {
    // Ein Plan, der sich nicht lesen lässt, heisst: nichts zu holen (die Seite zeigt «Plan fehlerhaft»)
    let offene = [];
    if (garminErlaubt) {
      try {
        offene = offeneEinheiten({
          plan: stand.plan.daten, heuteIso: stand.heuteIso, auswertungen: stand.auswertungen, eigene,
        });
      } catch {
        offene = [];
      }
    }
    if (offene.length === 0 && coach.kandidaten(stand).length === 0) return;
    laeuft = true;
    try {
      if (offene.length > 0) await garminTeil(offene, stand, sofort);
      // Frisch: Die Rückmeldungen können während des Holens gekommen sein
      await coach.fragen(frischerStand(stand));
    } finally {
      laeuft = false;
    }
  }

  /**
   * Startet einen Durchgang, wenn das geht: keiner läuft, kein Aufruf hängt, Plan und Auswertungen
   * der Woche sind sicher geladen und (ohne «sofort») der letzte Versuch ist mindestens 5 Minuten her.
   */
  function versuchen({ sofort = false } = {}) {
    if (laeuft || haengend > 0) {
      nachholen = true;
      return Promise.resolve();
    }
    let stand;
    try {
      stand = lage();
    } catch {
      return Promise.resolve();
    }
    if (stand?.plan?.zustand !== 'da' || stand.auswertungen?.zustand !== 'da' || !Array.isArray(stand.auswertungen.daten)) {
      return Promise.resolve();
    }
    // Vor Ablauf der 5 Minuten wird nicht geholt, ein offener Text vom Coach darf aber kommen
    // (zum Beispiel, wenn die Rückmeldungen erst nach dem Holen geladen sind)
    const garminErlaubt = sofort || letzterVersuch === null || jetzt().getTime() - letzterVersuch >= NEU_HOLEN_NACH_MS;
    return durchgang(stand, sofort, garminErlaubt).catch(() => {
      console.error('CanDo: Neue Trainings lassen sich nicht holen');
    }).then(nachholenWennGewuenscht);
  }

  /**
   * Kam versuchen() während eines Durchgangs, gibt es danach genau einen Versuch mit dem Stand von
   * dann (ohne «sofort», also frühestens nach 5 Minuten wieder bei Garmin). Nur ein Anstoss von
   * aussen setzt «nachholen», darum entsteht keine Schleife.
   */
  function nachholenWennGewuenscht() {
    if (!nachholen || laeuft || haengend > 0) return undefined;
    nachholen = false;
    return versuchen();
  }

  return { versuchen };
}
