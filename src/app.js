// Startet CanDo: lokal mit erfundenen Testdaten, im Artefakt mit dem Plan aus dem
// Datenspeicher (Spec 004, Abschnitte 1 und 2). Im Artefakt nie Testdaten.
// Kehrt man auf die Seite zurück, springt sie auf einen neuen Tag und lädt den Plan still neu.
// Im Artefakt lädt sie dazu die Rückmeldungen (Spec 006, Abschnitt 4). Das Formular «Feedback» gibt
// es bis 6-4c nur lokal: Im Artefakt bekommt die Startseite keine Option «feedback».
// Fenster, Dokument und Uhr werden übergeben, damit Tests sie nachbauen können.
import { isoAusDatum } from './datum.js';
import { kopfOhneLiveDaten } from './kopf.js';
import { planSchluessel } from './plan.js';
import { planLaderErstellen, planLesen } from './planspeicher.js';
import { rueckmeldungenLesen } from './rueckmeldungspeicher.js';
import { startseiteAufbauen, startseiteErstellen } from './startseite.js';
import { testdatenErstellen } from './testdaten.js';
import { umgebungErkennen } from './umgebung.js';

// Nur das Screenshot-Skript setzt «candoTestfall», um fehlende Daten zu zeigen.
// Unbekannte Werte gelten als «normal». Im Artefakt zählt es nie.
const FAELLE = [
  'normal', 'ohne-tagesform', 'ohne-empfehlung', 'ohne-plan', 'ohne-zustand', 'ohne-kartenwerte',
  'runde-mit-teilen', 'lange-stufe', 'lange-namen', 'runde-mit-koerperbild', 'ohne-schritte', 'gemischt', 'kurs-ohne-schritte', 'zu-neu',
  'kraft-uebungen', 'kraft-vorschlag',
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
  let heute = isoAusDatum(jetzt());

  /** Ruft «tun» mit dem heutigen Tag auf, wenn die Seite wieder sichtbar ist. Nie in einer Schleife. */
  const beimZurueckkehren = (tun) => dokument.addEventListener('visibilitychange', () => {
    if (dokument.visibilityState === 'visible') tun(isoAusDatum(jetzt()));
  });

  if (umgebung === 'lokal') {
    const fall = FAELLE.includes(fenster?.candoTestfall) ? fenster.candoTestfall : 'normal';
    erfundenesZeigen(dokument, true);
    // Rückmeldungen nur im Arbeitsspeicher, am Anfang die erfundenen aus den Testdaten (Spec 006)
    let rueckmeldungen = null;
    let seite = null;
    const feedback = {
      jetzt,
      speichern: (schluessel, dokumentNeu) => {
        rueckmeldungen = [...rueckmeldungen.filter((e) => e.schluessel !== schluessel), { schluessel, daten: dokumentNeu }];
        seite.gespeichertMelden({ schluessel, dokument: dokumentNeu });
      },
    };
    const aufbauen = () => {
      const daten = testdatenErstellen(heute, fall);
      rueckmeldungen ??= daten.rueckmeldungen;
      seite = startseiteAufbauen(dokument, { ...daten, rueckmeldungen }, heute, { feedback });
    };
    aufbauen();
    // Neuer Tag: alles neu, auch Kopf und Karten, denn die Testdaten hängen am Datum.
    beimZurueckkehren((neu) => {
      if (neu === heute) return;
      heute = neu;
      aufbauen();
    });
    return;
  }

  erfundenesZeigen(dokument, false);
  const schluessel = () => planSchluessel(heute);
  let lader = null;
  const seite = startseiteErstellen(dokument, heute, kopfOhneLiveDaten(), {
    nochmals: () => lader.laden(schluessel()),
  });

  // Ein Fehler beim Anzeigen darf die Seite nicht leer lassen: Dann gilt der Plan als fehlerhaft.
  function sicherAnzeigen(anzeigen) {
    try {
      anzeigen();
    } catch (fehler) {
      console.error('CanDo: Plan lässt sich nicht anzeigen', fehler);
      seite.planSetzen({ zustand: 'unlesbar' });
    }
  }

  function melden(stand) {
    if (stand.schluessel !== schluessel()) return;
    sicherAnzeigen(() => seite.planSetzen(stand));
  }

  lader = planLaderErstellen({
    lesen: (s) => planLesen(fenster.claude, s),
    melden,
    zeitgeber: fenster,
    zeit: () => jetzt().getTime(),
  });
  lader.laden(schluessel());

  // Rückmeldungen: eigener Lader neben dem Plan, Schlüssel ist der heutige Tag (60 Tage zurück).
  // Ein Fehler hier lässt das Training stehen. Nichts davon kommt in die Konsole.
  // Der Stand wird ab 6-4 angezeigt: { zustand: 'laden' | 'fehler' } oder { zustand: 'da', daten }.
  let rueckmeldungen = { zustand: 'laden' };
  const rueckmeldungLader = planLaderErstellen({
    lesen: (tag) => rueckmeldungenLesen(fenster.claude, tag),
    melden: (stand) => {
      if (stand.schluessel === heute) rueckmeldungen = stand;
    },
    zeitgeber: fenster,
    zeit: () => jetzt().getTime(),
  });
  rueckmeldungLader.laden(heute);

  // Neuer Tag: Tag wechseln. In einer neuen Woche (oder nach einem Ladefehler) lädt laden() den Plan.
  // Sonst lädt auffrischen() still neu, wenn die letzte Antwort älter als 5 Minuten ist.
  // Die Rückmeldungen laden mit: laden(), solange es für heute keine Antwort gibt (auch nach
  // einem Fehler), sonst still auffrischen().
  beimZurueckkehren((neu) => {
    let planNeuGeladen = false;
    if (neu !== heute) {
      heute = neu;
      sicherAnzeigen(() => seite.heuteSetzen(neu));
      planNeuGeladen = lader.laden(schluessel());
    }
    if (!rueckmeldungLader.laden(heute)) rueckmeldungLader.auffrischen(heute);
    if (!planNeuGeladen) lader.auffrischen(schluessel());
  });
}
