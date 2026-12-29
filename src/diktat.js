// «Notiz sprechen» (Spec 006, Abschnitt 5): Verteiler für die eine Schnittstelle «dictation» der Seite.
// Ohne Oberfläche. Die Plattform hält das Mikrofon und liefert nur Text, nie Ton.
//
// Die Schnittstelle gibt es einmal pro Seite, ihre Worte gehen an alle, die zuhören. Darum bekommt
// hier immer nur ein Besitzer (das offene Formular) Worte. Ist sein Formular zu, fallen Worte, die
// danach noch kommen, weg: Sie landen nie in einem anderen Formular. Startet ein neues Formular,
// während das alte noch die letzten Worte liefert, wartet es, bis die alte Sitzung zu Ende ist.
//
// Nie startet hier ein Mikrofon von selbst: start() kommt nur aus starten(), und das ruft nur der
// Knopf «Notiz sprechen».

/** Höchstens so lange wartet «Feedback speichern» auf die letzten Worte. */
export const LETZTE_WORTE_MS = 5000;
export const SPRACHE = 'de';

// Gründe und Fehlercodes: Danach gibt es den Knopf bis zum Neuladen nicht mehr (Entscheid von Can)
const WEG = new Set(['not_granted', 'unavailable']);
// Normal beendet oder von Can abgebrochen: kein Satz
const STILL = new Set(['stopped', 'viewer_stopped', 'hidden', 'time_limit', 'dismissed']);

/**
 * Was ein Grund oder Fehlercode für die Seite heisst: 'weg', 'still' oder 'fehler'.
 * Unbekanntes zählt als Fehler (so steht es in der Beschreibung der Schnittstelle).
 */
export function diktatFolge(code) {
  if (WEG.has(code)) return 'weg';
  if (STILL.has(code)) return 'still';
  return 'fehler';
}

/** true, wenn «api» aussieht wie die Schnittstelle «dictation». Sonst gilt sie als nicht da. */
export function diktatPasst(api) {
  if (api === null || typeof api !== 'object') return false;
  return ['start', 'stop', 'active', 'onFinal', 'onPartial', 'onState'].every((name) => typeof api[name] === 'function');
}

/** Ruft eine Funktion auf, ohne dass ein Fehler nach aussen geht. Nie Inhalte in die Konsole. */
function sicher(funktion, ...werte) {
  try {
    funktion?.(...werte);
  } catch {
    console.error('CanDo: Sprechen lässt sich nicht anzeigen');
  }
}

/** Ablehnung eines Versprechens fangen, auch wenn es gar keins ist. */
function fangen(ergebnis, beiFehler = () => {}) {
  if (ergebnis && typeof ergebnis.then === 'function') ergebnis.then(() => {}, beiFehler);
}

/**
 * @param {{ zeitgeber?: { setTimeout: Function, clearTimeout: Function } }} [optionen]
 * @returns Verteiler mit:
 * - stand(): 'warten' (claude.use läuft noch), 'da', 'fehlt' (null oder kein passendes Objekt)
 *   oder 'weg' (abgelehnt oder hier nicht möglich, bis zum Neuladen)
 * - setzen(api): Antwort von claude.use("dictation"), einmal
 * - beiStand(fn): fn() nach jeder Änderung von stand(); gibt eine Abmeldung zurück
 * - starten(besitzer, rufe): start() sofort, ohne vorher etwas abzuwarten. rufe: { zustand(state),
 *   final(text), vorlaeufig(text), fehler() }. Gibt false zurück, wenn es nicht geht.
 * - anhalten(besitzer): stop(), die letzten Worte kommen noch
 * - fertigWarten(besitzer, ms): stop() und warten, bis die letzten Worte da sind, höchstens ms.
 *   Danach bekommt der Besitzer keine Worte mehr.
 * - beenden(besitzer): stop(), der Besitzer bekommt ab sofort nichts mehr (Formular zu)
 * - aktiv(besitzer): true, solange dieser Besitzer zuhört oder darauf wartet
 * - alleBeenden(): wie beenden für alle
 */
export function diktatErstellen({ zeitgeber = globalThis } = {}) {
  let api = null;
  let stand = 'warten';
  const beobachter = new Set();
  // Sitzung: { besitzer, rufe }. «aktuell» bekommt Worte und Zustand. «wartend» kommt dran,
  // sobald die alte Sitzung bei «idle» ist.
  let aktuell = null;
  let wartend = null;

  function standSetzen(neu) {
    if (stand === neu) return;
    stand = neu;
    for (const fn of [...beobachter]) sicher(fn);
  }

  function folgen(sitzung, code) {
    const folge = diktatFolge(code);
    if (folge === 'weg') standSetzen('weg');
    else if (folge === 'fehler') sicher(sitzung?.rufe.fehler);
  }

  function zustandMelden({ state, reason } = {}) {
    if (state !== 'idle') {
      // Hört die Plattform zu, obwohl kein Formular mehr zuhören will (zum Beispiel weil ein frühes
      // stop() während «starting» nicht griff): nochmals anhalten. Nie läuft ein Mikrofon ohne Formular.
      if (aktuell === null && wartend === null && (state === 'starting' || state === 'listening')) {
        fangen(stoppen());
        return;
      }
      sicher(aktuell?.rufe.zustand, state);
      return;
    }
    // Die laufende Sitzung ist zu Ende. Ihr Besitzer erfährt den Grund, dann kommt die wartende dran.
    const fertig = aktuell;
    aktuell = wartend;
    wartend = null;
    sicher(fertig?.rufe.zustand, 'idle');
    if (reason !== undefined) folgen(fertig, reason);
  }

  function setzen(neu) {
    if (stand !== 'warten') return;
    if (!diktatPasst(neu)) {
      standSetzen('fehlt');
      return;
    }
    api = neu;
    try {
      api.onState((e) => zustandMelden(e));
      api.onFinal((e) => {
        if (typeof e?.text === 'string' && e.text !== '') sicher(aktuell?.rufe.final, e.text);
      });
      api.onPartial((e) => sicher(aktuell?.rufe.vorlaeufig, typeof e?.text === 'string' ? e.text : ''));
    } catch {
      api = null;
      standSetzen('fehlt');
      return;
    }
    standSetzen('da');
  }

  const laeuft = () => {
    try {
      return api.active() === true;
    } catch {
      return false;
    }
  };

  const stoppen = () => {
    try {
      return api.stop();
    } catch {
      return null;
    }
  };

  function starten(besitzer, rufe) {
    if (stand !== 'da') return false;
    if (aktuell?.besitzer === besitzer || wartend?.besitzer === besitzer) return true;
    const sitzung = { besitzer, rufe };
    // Liefert eine frühere Sitzung noch die letzten Worte, kommt diese erst danach dran
    if (aktuell === null && !laeuft()) aktuell = sitzung;
    else wartend = sitzung;
    let ergebnis;
    try {
      ergebnis = api.start({ language: SPRACHE });
    } catch {
      ergebnis = Promise.reject({ code: 'upstream_error' });
    }
    fangen(ergebnis, (fehler) => {
      const code = typeof fehler?.code === 'string' ? fehler.code : 'upstream_error';
      // Ohne Sitzung im Gang zählt der Besitzer nicht mehr als zuhörend
      if (aktuell === sitzung && !laeuft()) {
        aktuell = null;
        sicher(rufe.zustand, 'idle');
      }
      if (wartend === sitzung) {
        wartend = null;
        sicher(rufe.zustand, 'idle');
      }
      folgen(sitzung, code);
    });
    return true;
  }

  function anhalten(besitzer) {
    if (aktuell?.besitzer === besitzer || wartend?.besitzer === besitzer) fangen(stoppen());
  }

  function beenden(besitzer) {
    let betroffen = false;
    if (aktuell?.besitzer === besitzer) {
      aktuell = null;
      betroffen = true;
    }
    if (wartend?.besitzer === besitzer) {
      wartend = null;
      betroffen = true;
    }
    if (betroffen) fangen(stoppen());
  }

  function fertigWarten(besitzer, ms = LETZTE_WORTE_MS) {
    if (aktuell?.besitzer !== besitzer && wartend?.besitzer !== besitzer) return Promise.resolve();
    return new Promise((fertig) => {
      let uhr = null;
      const ende = () => {
        if (uhr !== null) zeitgeber.clearTimeout(uhr);
        uhr = null;
        // Später kommt nichts mehr in diese Notiz: Das Dokument ist dann schon unterwegs
        if (aktuell?.besitzer === besitzer) aktuell = null;
        if (wartend?.besitzer === besitzer) wartend = null;
        fertig();
      };
      uhr = zeitgeber.setTimeout(ende, ms);
      const ergebnis = stoppen();
      if (ergebnis && typeof ergebnis.then === 'function') ergebnis.then(ende, ende);
      else ende();
    });
  }

  function alleBeenden() {
    const betroffen = aktuell !== null || wartend !== null;
    aktuell = null;
    wartend = null;
    if (betroffen && api !== null) fangen(stoppen());
  }

  return {
    stand: () => stand,
    setzen,
    beiStand(fn) {
      beobachter.add(fn);
      return () => beobachter.delete(fn);
    },
    starten,
    anhalten,
    beenden,
    fertigWarten,
    aktiv: (besitzer) => aktuell?.besitzer === besitzer || wartend?.besitzer === besitzer,
    alleBeenden,
  };
}
