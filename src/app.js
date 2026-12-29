// Startet CanDo: lokal mit erfundenen Testdaten, im Artefakt mit dem Plan aus dem
// Datenspeicher (Spec 004, Abschnitte 1 und 2). Im Artefakt nie Testdaten.
// Neuer Tag und Neuladen beim Zurückkehren auf die Seite folgen in einem eigenen Teil.
// Fenster, Dokument und Uhr werden übergeben, damit Tests sie nachbauen können.
import { isoAusDatum } from './datum.js';
import { kopfOhneLiveDaten } from './kopf.js';
import { planSchluessel } from './plan.js';
import { planLaderErstellen, planLesen } from './planspeicher.js';
import { startseiteAufbauen, startseiteErstellen } from './startseite.js';
import { testdatenErstellen } from './testdaten.js';
import { umgebungErkennen } from './umgebung.js';

// Nur das Screenshot-Skript setzt «candoTestfall», um fehlende Daten zu zeigen.
// Unbekannte Werte gelten als «normal». Im Artefakt zählt es nie.
const FAELLE = [
  'normal', 'ohne-tagesform', 'ohne-empfehlung', 'ohne-plan', 'ohne-zustand', 'ohne-kartenwerte',
  'runde-mit-teilen', 'lange-stufe', 'ohne-schritte', 'gemischt', 'kurs-ohne-schritte', 'zu-neu',
];

/** Karten und Hinweis auf Testdaten: nur lokal sichtbar. */
function erfundenesZeigen(dokument, sichtbar) {
  for (const id of ['karten-bereich', 'hinweis']) dokument.getElementById(id).hidden = !sichtbar;
}

/**
 * @param {{ dokument: Document, fenster: object, jetzt?: () => Date }} optionen
 *   «fenster» ist zum Beispiel globalThis. Darüber kommen claude, setTimeout und clearTimeout.
 */
export function appStarten({ dokument, fenster, jetzt = () => new Date() }) {
  const umgebung = umgebungErkennen(fenster);
  dokument.documentElement.dataset.umgebung = umgebung;
  const heute = isoAusDatum(jetzt());

  if (umgebung === 'lokal') {
    const fall = FAELLE.includes(fenster?.candoTestfall) ? fenster.candoTestfall : 'normal';
    erfundenesZeigen(dokument, true);
    startseiteAufbauen(dokument, testdatenErstellen(heute, fall), heute);
    return;
  }

  erfundenesZeigen(dokument, false);
  const schluessel = planSchluessel(heute);
  let lader = null;
  const seite = startseiteErstellen(dokument, heute, kopfOhneLiveDaten(), {
    nochmals: () => lader.laden(schluessel),
  });

  // Ein Fehler beim Anzeigen darf die Seite nicht leer lassen: Dann gilt der Plan als fehlerhaft.
  function melden(stand) {
    if (stand.schluessel !== schluessel) return;
    try {
      seite.planSetzen(stand);
    } catch (fehler) {
      console.error('CanDo: Plan lässt sich nicht anzeigen', fehler);
      seite.planSetzen({ zustand: 'unlesbar' });
    }
  }

  lader = planLaderErstellen({
    lesen: (s) => planLesen(fenster.claude, s),
    melden,
    zeitgeber: fenster,
  });
  lader.laden(schluessel);
}
