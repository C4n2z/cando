/**
 * Erkennt, ob die Seite als Claude-Artefakt läuft oder lokal im Browser.
 * Reine Funktion: Sie liest nur das übergebene Fenster und wirft nie.
 *
 * @param {object | undefined} fenster zum Beispiel globalThis
 * @returns {'artefakt' | 'lokal'}
 */
export function umgebungErkennen(fenster) {
  try {
    return typeof fenster?.claude?.use === 'function' ? 'artefakt' : 'lokal';
  } catch {
    return 'lokal';
  }
}
