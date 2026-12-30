// Gemeinsames Rufen der Werkzeuge von athletedata (Spec 008, Abschnitt 2, und Spec 009, Abschnitt 1).
// Holen der Trainings (holen.js) und der Tagesform (tagesformholen.js) teilen sich eine Verbindung,
// damit nie zwei Aufrufe gleichzeitig laufen. Ohne Oberfläche. claude und Zeitgeber werden übergeben.
//
// - Eine Warteschlange: Es läuft immer nur eine Arbeit. Hängt ein Aufruf nach seiner Frist noch,
//   beginnt keine neue Arbeit, bis er antwortet. Wartende Arbeiten starten nach Rang, bei gleichem
//   Rang in der Reihenfolge, in der sie kamen. So gilt beim Öffnen: Tagesform und Schlaf, neue
//   Trainings, letzte Woche (Spec 009, Abschnitt 1).
// - Jeder Aufruf hat eine Frist von 60 Sekunden. Meldet er «retryable», gibt es genau eine
//   Wiederholung, nach höchstens 10 Sekunden. Fehler behalten nur ihren Code, nie die Meldung.
// - Nichts aus Antworten oder Fehlern kommt in die Konsole.
import { istObjekt } from './schritt.js';

/** Name des Connectors, wie ihn Claude zeigt. */
export const ATHLETEDATA = 'athletedata';
/** Frist pro Aufruf. Danach zählt er als Fehler. */
export const FRIST_MS = 60 * 1000;
/** Wartezeit vor der einen Wiederholung, wenn der Fehler keine nennt. */
export const WIEDERHOLEN_MS = 2000;
/** Länger wird vor der Wiederholung nie gewartet. */
export const WIEDERHOLEN_HOECHSTENS_MS = 10000;
/** Rang in der Warteschlange: kleiner zuerst. */
export const RANG = Object.freeze({ tagesform: 1, trainings: 2, woche: 3 });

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

/** Wartezeit vor der Wiederholung: retryAfterMs (Zahl ab 0), sonst 2 Sekunden, höchstens 10 Sekunden. */
export function wiederholenNachMs(fehler) {
  const wunsch = istObjekt(fehler) ? fehler.retryAfterMs : undefined;
  const ms = typeof wunsch === 'number' && Number.isFinite(wunsch) && wunsch >= 0 ? wunsch : WIEDERHOLEN_MS;
  return Math.min(ms, WIEDERHOLEN_HOECHSTENS_MS);
}

/** Fehler mit Code, ohne Inhalte aus einer Antwort. */
export const fehlerMit = (code) => ({ code });

/**
 * @param {{ claude: object, zeitgeber?: { setTimeout: Function, clearTimeout: Function } }} optionen
 * @returns {{ exklusiv: (rang: number, arbeit: () => Promise) => Promise, mitFrist: (arbeit: Function) => Promise,
 *   mcpHolen: () => Promise<object>, rufenRoh: (mcp: object, werkzeug: string, eingabe: object) => Promise,
 *   frei: () => boolean }}
 */
export function verbindungErstellen({ claude, zeitgeber = globalThis }) {
  // Aufrufe, deren Frist abgelaufen ist, die aber noch nicht geantwortet haben
  let haengend = 0;
  let laeuft = false;
  let nummer = 0;
  const warteschlange = [];

  /** Startet die nächste Arbeit, wenn keine läuft und nichts hängt. */
  function weiter() {
    if (laeuft || haengend > 0 || warteschlange.length === 0) return;
    warteschlange.sort((a, b) => a.rang - b.rang || a.nummer - b.nummer);
    const { arbeit, ja, nein } = warteschlange.shift();
    laeuft = true;
    Promise.resolve().then(arbeit).then(ja, nein).finally(() => {
      laeuft = false;
      weiter();
    });
  }

  /**
   * Arbeit in die Warteschlange. Sie beginnt erst, wenn keine andere läuft und kein Aufruf hängt.
   * Das Versprechen geht mit dem Ergebnis der Arbeit auf.
   */
  function exklusiv(rang, arbeit) {
    return new Promise((ja, nein) => {
      nummer += 1;
      warteschlange.push({ rang, nummer, arbeit, ja, nein });
      // Erst nach dem laufenden Code: Was im selben Moment dazukommt, reiht sich nach Rang ein
      Promise.resolve().then(weiter);
    });
  }

  /** Arbeit mit Frist. Antwortet sie zu spät, zählt sie noch als hängend, bis sie antwortet. */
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
          weiter();
          return;
        }
        vorbei = true;
        zeitgeber.clearTimeout(uhr);
        tun(wert);
      };
      Promise.resolve().then(arbeit).then(ende(ja), ende(nein));
    });
  }

  /** Der Zugang zu den Connectors, oder ein Fehler «kein_mcp». */
  async function mcpHolen() {
    if (typeof claude?.use !== 'function') throw fehlerMit('kein_mcp');
    const mcp = await mitFrist(() => claude.use('mcp'));
    if (!mcp || typeof mcp.callTool !== 'function') throw fehlerMit('kein_mcp');
    return mcp;
  }

  /**
   * Ein Werkzeug von athletedata rufen, die ganze Antwort. Meldet callTool «retryable: true», gibt es
   * genau eine Wiederholung (nach wiederholenNachMs). Fehler behalten nur ihren Code.
   */
  async function rufenRoh(mcp, werkzeug, eingabe) {
    // Hängt ein Aufruf noch (auch aus derselben Arbeit), beginnt kein neuer: nie zwei gleichzeitig
    const aufruf = () => (haengend > 0
      ? Promise.reject(fehlerMit('haengt'))
      : mitFrist(() => mcp.callTool(ATHLETEDATA, werkzeug, eingabe, { cache: false })));
    try {
      try {
        return await aufruf();
      } catch (fehler) {
        // Die eigene Frist ist nie «retryable»: Dann hängt der Aufruf vielleicht noch
        if (!istObjekt(fehler) || fehler.retryable !== true) throw fehler;
        await new Promise((fertig) => { zeitgeber.setTimeout(fertig, wiederholenNachMs(fehler)); });
        return await aufruf();
      }
    } catch (fehler) {
      throw fehlerMit(istObjekt(fehler) && typeof fehler.code === 'string' ? fehler.code : 'upstream_error');
    }
  }

  return {
    exklusiv, mitFrist, mcpHolen, rufenRoh, frei: () => !laeuft && haengend === 0 && warteschlange.length === 0,
  };
}
