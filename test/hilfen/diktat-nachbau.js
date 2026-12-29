// Nachgebaute Schnittstelle «dictation» für Tests (Spec 006, Abschnitt 5). Alle Texte sind erfunden.

/**
 * Nachgebaute Schnittstelle. «start» und «stop» merken sich die Aufrufe. Mit sagen(), vorlaeufig()
 * und zustand() spielt der Test die Plattform. stopAntwort: 'sofort' oder 'haengt'.
 */
export function diktatNachbauen({ startFehler = null, stopAntwort = 'sofort' } = {}) {
  const zuhoerer = { state: [], final: [], partial: [] };
  let state = 'idle';
  const aufrufe = [];
  let stopFertig = null;
  const api = {
    start(optionen) {
      aufrufe.push(['start', optionen]);
      if (startFehler) return Promise.reject({ code: startFehler, message: 'erfunden' });
      return Promise.resolve();
    },
    stop() {
      aufrufe.push(['stop']);
      if (stopAntwort === 'haengt') return new Promise((ja) => { stopFertig = ja; });
      return Promise.resolve();
    },
    active: () => state !== 'idle',
    onState: (fn) => { zuhoerer.state.push(fn); return () => {}; },
    onFinal: (fn) => { zuhoerer.final.push(fn); return () => {}; },
    onPartial: (fn) => { zuhoerer.partial.push(fn); return () => {}; },
  };
  return {
    api,
    aufrufe,
    zustand(neu, reason) {
      state = neu;
      for (const fn of zuhoerer.state) fn(reason === undefined ? { state: neu } : { state: neu, reason });
    },
    sagen: (text) => zuhoerer.final.forEach((fn) => fn({ text })),
    vorlaeufig: (text) => zuhoerer.partial.forEach((fn) => fn({ text })),
    stopBeenden: () => stopFertig?.(),
  };
}
