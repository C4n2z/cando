// Startet CanDo: lokal mit erfundenen Testdaten, im Artefakt mit dem Plan aus dem
// Datenspeicher (Spec 004, Abschnitte 1 und 2). Im Artefakt nie Testdaten.
// Kehrt man auf die Seite zurück, springt sie auf einen neuen Tag und lädt den Plan still neu.
// Dazu lädt sie die Rückmeldungen (Spec 006, Abschnitt 4). Das Formular «Feedback» speichert über
// den Speicherer aus rueckmeldungspeicher.js, im Artefakt in den Datenspeicher, lokal in den Arbeitsspeicher.
// Fenster, Dokument und Uhr werden übergeben, damit Tests sie nachbauen können.
import { verbindungErstellen } from './athletedata.js';
import { auswertungenLesen, kartenLesen } from './auswertungspeicher.js';
import { isoAusDatum, wocheBerechnen } from './datum.js';
import { diktatErstellen } from './diktat.js';
import { holenErstellen } from './holen.js';
import { kopfOhneLiveDaten } from './kopf.js';
import { planSchluessel } from './plan.js';
import { planLaderErstellen, planLesen } from './planspeicher.js';
import { rueckmeldungSchreiben, rueckmeldungSpeichererErstellen, rueckmeldungenLesen } from './rueckmeldungspeicher.js';
import { startseiteAufbauen, startseiteErstellen } from './startseite.js';
import { tagesformHolenErstellen } from './tagesformholen.js';
import { garminNachbauErstellen, testdatenErstellen } from './testdaten.js';
import { umgebungErkennen } from './umgebung.js';

// Nur das Screenshot-Skript setzt «candoTestfall», um fehlende Daten zu zeigen.
// Unbekannte Werte gelten als «normal». Im Artefakt zählt es nie.
const FAELLE = [
  'normal', 'ohne-tagesform', 'ohne-empfehlung', 'ohne-plan', 'ohne-zustand', 'ohne-kartenwerte',
  'runde-mit-teilen', 'lange-stufe', 'lange-namen', 'runde-mit-koerperbild', 'ohne-schritte', 'gemischt', 'kurs-ohne-schritte', 'zu-neu',
  'kraft-uebungen', 'kraft-vorschlag', 'kraft-schmerzen', 'auswertung', 'auswertung-ohne-bild', 'auswertung-schmerzen',
  // Spec 008: Holen mit einem erfundenen Nachbau von athletedata und von claude.use("sample")
  'holen', 'holen-laeuft', 'holen-nicht-verbunden', 'holen-nicht-erlaubt', 'holen-fehler', 'holen-coach-schreibt',
];

/**
 * Nachbau für die Testfälle «holen…» (nur lokal): wie athletedata antwortet und ob der Coach schreibt.
 * Alle Antworten und der Text sind erfunden. Der Text nutzt nur Zahlen aus den erfundenen Daten.
 */
const HOLEN_FAELLE = {
  holen: {},
  'holen-laeuft': { haengt: true },
  'holen-nicht-verbunden': { mcp: false },
  'holen-nicht-erlaubt': { antworten: { liste: () => { throw { code: 'not_granted' }; } } },
  'holen-fehler': { antworten: { liste: () => { throw { code: 'upstream_error' }; } } },
  'holen-coach-schreibt': { coach: { haengt: true } },
};
const ERFUNDENER_COACH = {
  antwort: {
    absaetze: [
      'Erfunden: Du bist 46 min ruhig gelaufen, im Schnitt mit 134 bpm. Das passt gut zum Plan.',
      'Erfunden: Bleib beim nächsten lockeren Lauf genauso ruhig.',
    ],
  },
};

/** Montag der Woche um «iso»: Schlüssel, unter dem die Auswertungen einer Woche geladen werden. */
const montagVon = (iso) => wocheBerechnen(iso)[0].iso;

/**
 * Testfall lokal: vom Screenshot-Skript («candoTestfall») oder aus der Adresse («?fall=kraft-vorschlag»),
 * damit Can ihn mit npm start ansehen kann. Unbekannte Werte gelten als «normal». Im Artefakt zählt
 * beides nie (dort wird diese Funktion nicht gerufen).
 */
function testfallLesen(fenster) {
  if (FAELLE.includes(fenster?.candoTestfall)) return fenster.candoTestfall;
  try {
    const fall = new URLSearchParams(String(fenster?.location?.search ?? '')).get('fall');
    return FAELLE.includes(fall) ? fall : 'normal';
  } catch {
    return 'normal';
  }
}

/** Zeitgeber fürs Speichern: der des Fensters, sonst der von JavaScript (lokale Tests). */
const zeitgeberVon = (fenster) => (typeof fenster?.setTimeout === 'function' ? fenster : globalThis);

/**
 * Was das Formular «Feedback» von der App braucht: Uhr, Fenster (für reduzierte Bewegung beim
 * Scrollen), speichern mit der Kennung des Formulars und verwerfen nach «Eingaben verwerfen?».
 * Dazu «Notiz sprechen»: der Verteiler und ob das Gerät Touch hat (für den Satz zur Tastatur).
 */
const feedbackVon = (speicherer, { jetzt, fenster, diktat }) => ({
  jetzt,
  fenster,
  diktat,
  touch: () => {
    try {
      return fenster?.matchMedia?.('(any-pointer: coarse)')?.matches === true;
    } catch {
      return false;
    }
  },
  speichern: (schluessel, dokumentNeu, von) => speicherer.speichern(schluessel, dokumentNeu, von),
  verwerfen: (schluessel) => speicherer.verwerfen(schluessel),
});

/**
 * Meldung des Speicherers an die Seite. Wirft die Seite dabei, kommt nur der Satz in die Konsole,
 * nie das Fehlerobjekt, und der Speicherer läuft weiter (sonst bliebe «Wird gespeichert» stehen).
 */
function speicherSicherMelden(seite, meldung) {
  try {
    seite.speicherMelden(meldung);
  } catch {
    console.error('CanDo: Feedback lässt sich nicht anzeigen');
  }
}

/**
 * «Notiz sprechen» (Spec 006, Abschnitt 5): claude.use("dictation") einmal beim Start fragen, nie
 * darauf warten. Das kann über 60 Sekunden dauern; bis dahin hält das Formular den Platz frei.
 * Fragen öffnet kein Mikrofon, das tut erst start() nach dem Tippen auf «Notiz sprechen».
 * Lokal gibt es kein claude: dann gleich null.
 */
function diktatHolen(fenster, diktat) {
  Promise.resolve()
    .then(() => fenster.claude.use('dictation'))
    .then((api) => diktat.setzen(api ?? null), () => diktat.setzen(null));
}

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

  /**
   * Ruft «tun» mit dem heutigen Tag auf, wenn die Seite wieder sichtbar ist. Nie in einer Schleife.
   * Spec 009, Kriterium 7: Bleibt die Seite über Mitternacht offen, kommt der neue Tag auch ohne
   * Zurückkehren. Dafür steht genau ein Zeitgeber auf der nächsten Mitternacht; er wird bei jedem
   * Zurückkehren neu gestellt und ruft «tun» nur, wenn wirklich ein neuer Tag ist.
   */
  const beimZurueckkehren = (tun) => {
    const zeitgeber = zeitgeberVon(fenster);
    let mitternacht = null;
    const stellen = () => {
      if (mitternacht !== null) zeitgeber.clearTimeout(mitternacht);
      const jetztDatum = jetzt();
      const morgen = new Date(jetztDatum.getFullYear(), jetztDatum.getMonth(), jetztDatum.getDate() + 1, 0, 0, 1);
      mitternacht = zeitgeber.setTimeout(() => {
        mitternacht = null;
        if (isoAusDatum(jetzt()) !== heute) tun(isoAusDatum(jetzt()));
        stellen();
      }, Math.max(1000, morgen.getTime() - jetztDatum.getTime()));
      // Nur unter Node (Tests): Der Zeitgeber allein hält den Prozess nicht offen. Im Browser ist es eine Zahl.
      mitternacht?.unref?.();
    };
    stellen();
    dokument.addEventListener('visibilitychange', () => {
      if (dokument.visibilityState !== 'visible') return;
      stellen();
      tun(isoAusDatum(jetzt()));
    });
  };

  if (umgebung === 'lokal') {
    const fall = testfallLesen(fenster);
    erfundenesZeigen(dokument, true);
    // Rückmeldungen nur im Arbeitsspeicher, am Anfang die erfundenen aus den Testdaten (Spec 006)
    // Gespeichert wird über denselben Speicherer wie im Artefakt.
    let rueckmeldungen = null;
    let seite = null;
    const speicherer = rueckmeldungSpeichererErstellen({
      schreiben: async (schluessel, dokumentNeu) => {
        rueckmeldungen = [...rueckmeldungen.filter((e) => e.schluessel !== schluessel), { schluessel, daten: dokumentNeu }];
      },
      melden: (meldung) => speicherSicherMelden(seite, meldung),
      zeitgeber: zeitgeberVon(fenster),
    });
    // Lokal gibt es kein claude, also auch kein «dictation»
    const diktat = diktatErstellen({ zeitgeber: zeitgeberVon(fenster) });
    diktat.setzen(null);
    const feedback = feedbackVon(speicherer, { jetzt, fenster, diktat });
    // Spec 008, Testfall «holen»: Holen mit dem erfundenen Nachbau von athletedata, gespeichert im Arbeitsspeicher
    let holen = null;
    const aufbauen = () => {
      // Der Neuaufbau ersetzt auch ein offenes Formular: Nie läuft danach noch ein Zuhören weiter
      diktat.alleBeenden();
      const daten = testdatenErstellen(heute, fall);
      rueckmeldungen ??= daten.rueckmeldungen;
      seite = startseiteAufbauen(dokument, { ...daten, rueckmeldungen }, heute, {
        feedback, holenNochmals: () => holen?.versuchen({ sofort: true }),
      });
      if (!Object.hasOwn(HOLEN_FAELLE, fall)) return;
      let auswertungen = daten.auswertungen;
      const nachbau = garminNachbauErstellen(heute, {
        zeitgeber: zeitgeberVon(fenster), wartenMs: 800, auswertungen, coach: ERFUNDENER_COACH, ...HOLEN_FAELLE[fall],
      });
      holen = holenErstellen({
        claude: nachbau.claude,
        zeitgeber: zeitgeberVon(fenster),
        jetzt,
        lage: () => ({
          heuteIso: heute,
          plan: { zustand: 'da', daten: daten.plan },
          auswertungen: { zustand: 'da', daten: auswertungen },
          rueckmeldungen: { zustand: 'da', daten: rueckmeldungen },
        }),
        dazu: (eintrag) => {
          auswertungen = [...auswertungen.filter((e) => e.schluessel !== eintrag.schluessel), eintrag];
          seite.auswertungDazu(eintrag);
        },
        melden: (stand) => seite.holenMelden(stand),
        coachMelden: (meldung) => seite.coachMelden(meldung),
      });
      holen.versuchen();
    };
    aufbauen();
    // Neuer Tag: alles neu, auch Kopf und Karten, denn die Testdaten hängen am Datum.
    beimZurueckkehren((neu) => {
      if (neu !== heute) {
        heute = neu;
        aufbauen();
        return;
      }
      holen?.versuchen();
    });
    return;
  }

  erfundenesZeigen(dokument, false);
  const schluessel = () => planSchluessel(heute);
  let lader = null;
  // Speichern: immer nur ein Schreibvorgang, nur nach «Feedback speichern» (Spec 006, Abschnitt 4)
  let seite = null;
  const speicherer = rueckmeldungSpeichererErstellen({
    schreiben: (s, dokumentNeu) => rueckmeldungSchreiben(fenster.claude, s, dokumentNeu),
    melden: (meldung) => speicherSicherMelden(seite, meldung),
    zeitgeber: fenster,
  });
  const diktat = diktatErstellen({ zeitgeber: fenster });
  seite = startseiteErstellen(dokument, heute, kopfOhneLiveDaten(), {
    nochmals: () => lader.laden(schluessel()),
    feedback: feedbackVon(speicherer, { jetzt, fenster, diktat }),
    // Spec 007, 7-5: «karten» nur lesen, erst wenn eine Auswertung mit Strecke aufgeht
    kartenHolen: () => kartenLesen(fenster.claude),
    // Spec 008: «Nochmals versuchen» unter der Woche holt sofort
    holenNochmals: () => holen.versuchen({ sofort: true }),
  });
  diktatHolen(fenster, diktat);

  // Ein Fehler beim Anzeigen darf die Seite nicht leer lassen: Dann gilt der Plan als fehlerhaft.
  // In die Konsole kommt nur der Satz, nie das Fehlerobjekt: Seine Meldung kann Inhalte aus dem
  // Plan enthalten. Scheitert auch «Plan fehlerhaft», bleibt es beim Satz, ohne Fehler nach aussen.
  function sicherAnzeigen(anzeigen) {
    try {
      anzeigen();
      return;
    } catch {
      console.error('CanDo: Plan lässt sich nicht anzeigen');
    }
    try {
      seite.planSetzen({ zustand: 'unlesbar' });
    } catch {
      // Der Satz steht schon in der Konsole
    }
  }

  // Spec 008: Holen braucht die geladenen Stände der gezeigten Woche. Hier steht der jeweils letzte,
  // mit seinem Schlüssel; lage() gibt nur Stände, die zur gezeigten Woche passen.
  const staende = { plan: null, auswertungen: null, rueckmeldungen: null };
  // Spec 009: Holen der Trainings und der Tagesform teilen sich eine Verbindung. So laufen nie zwei
  // Aufrufe gleichzeitig, und beim Öffnen gilt: Tagesform, Schlaf, neue Trainings, letzte Woche.
  const verbindung = verbindungErstellen({ claude: fenster.claude, zeitgeber: fenster });
  /** Haben Plan und Auswertungen der Woche geantwortet? Erst dann hatte das Holen seine Chance. */
  const beantwortet = (stand, schluesselJetzt) => stand?.schluessel === schluesselJetzt && stand.zustand !== 'laden';
  const tagesform = tagesformHolenErstellen({
    claude: fenster.claude,
    verbindung,
    zeitgeber: fenster,
    jetzt,
    lage: () => ({
      heuteIso: heute,
      wocheBereit: beantwortet(staende.plan, schluessel()) && beantwortet(staende.auswertungen, montagVon(heute)),
    }),
    // Die Anzeige im Kopf und auf den Karten kommt mit Teil 9-3
  });
  tagesform.versuchen();
  const holen = holenErstellen({
    claude: fenster.claude,
    verbindung,
    zeitgeber: fenster,
    jetzt,
    lage: () => ({
      heuteIso: heute,
      plan: staende.plan?.schluessel === schluessel() ? staende.plan : null,
      auswertungen: staende.auswertungen?.schluessel === montagVon(heute) ? staende.auswertungen : null,
      rueckmeldungen: staende.rueckmeldungen?.schluessel === heute ? staende.rueckmeldungen : null,
    }),
    dazu: (eintrag) => seite.auswertungDazu(eintrag),
    melden: (stand) => seite.holenMelden(stand),
    coachMelden: (meldung) => seite.coachMelden(meldung),
  });
  /** Stand merken. Ein stilles Neuladen ohne Änderung meldet nichts, der alte Stand gilt dann weiter. */
  const merken = (art, stand) => {
    staende[art] = stand;
    holen.versuchen();
    // Die Woche kommt nach den neuen Trainings dran (Spec 009, Abschnitt 1)
    tagesform.versuchen();
  };

  function melden(stand) {
    if (stand.schluessel !== schluessel()) return;
    merken('plan', stand);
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
  // Der Stand ist { zustand: 'laden' | 'fehler' } oder { zustand: 'da', daten }. Bis er da ist, ist
  // «Feedback geben» gesperrt. Ein Fehler beim Anzeigen sperrt ihn ebenfalls, ohne Inhalt in der Konsole.
  const rueckmeldungLader = planLaderErstellen({
    lesen: (tag) => rueckmeldungenLesen(fenster.claude, tag),
    melden: (stand) => {
      // «laden» zeigt die Seite schon am Anfang. Danach bleibt bis zur Antwort der alte Stand stehen.
      if (stand.schluessel !== heute) return;
      if (stand.zustand !== 'laden') merken('rueckmeldungen', stand);
      if (stand.zustand === 'laden') return;
      try {
        seite.rueckmeldungenSetzen(stand);
        return;
      } catch {
        console.error('CanDo: Feedback lässt sich nicht anzeigen');
      }
      try {
        seite.rueckmeldungenSetzen({ zustand: 'fehler' });
      } catch {
        // Der Satz steht schon in der Konsole
      }
    },
    zeitgeber: fenster,
    zeit: () => jetzt().getTime(),
  });
  rueckmeldungLader.laden(heute);

  // Auswertungen (Spec 007, Abschnitt 4): nur lesend, eigener Lader, Schlüssel ist der Montag der Woche.
  // Ein Fehler lässt das Training stehen. Nichts davon kommt in die Konsole, ausser einem festen Satz.
  const auswertungLader = planLaderErstellen({
    lesen: (montag) => auswertungenLesen(fenster.claude, montag),
    melden: (stand) => {
      // Während des Ladens bleibt die Kurzfassung stehen, ohne Hinweis. Holen wartet dann (Spec 008).
      if (stand.schluessel !== montagVon(heute)) return;
      merken('auswertungen', stand);
      if (stand.zustand === 'laden') return;
      try {
        seite.auswertungenSetzen(stand);
        return;
      } catch {
        console.error('CanDo: Auswertung lässt sich nicht anzeigen');
      }
      try {
        seite.auswertungenSetzen({ zustand: 'fehler' });
      } catch {
        // Der Satz steht schon in der Konsole
      }
    },
    zeitgeber: fenster,
    zeit: () => jetzt().getTime(),
  });
  auswertungLader.laden(montagVon(heute));

  // Neuer Tag: Tag wechseln. In einer neuen Woche (oder nach einem Ladefehler) lädt laden() den Plan.
  // Sonst lädt auffrischen() still neu, wenn die letzte Antwort älter als 5 Minuten ist.
  // Die Rückmeldungen laden mit: laden(), solange es für heute keine Antwort gibt (auch nach
  // einem Fehler), sonst still auffrischen(). Die Auswertungen genauso, pro Woche.
  beimZurueckkehren((neu) => {
    let planNeuGeladen = false;
    if (neu !== heute) {
      heute = neu;
      sicherAnzeigen(() => seite.heuteSetzen(neu));
      planNeuGeladen = lader.laden(schluessel());
    }
    if (!rueckmeldungLader.laden(heute)) rueckmeldungLader.auffrischen(heute);
    if (!auswertungLader.laden(montagVon(heute))) auswertungLader.auffrischen(montagVon(heute));
    if (!planNeuGeladen) lader.auffrischen(schluessel());
    // Spec 008: beim Zurückkehren holen, frühestens 5 Minuten nach dem letzten Versuch.
    // Spec 009: die Tagesform zuerst, frühestens nach 60 Minuten (mit Tagesform von heute) oder 5 Minuten.
    tagesform.versuchen();
    holen.versuchen();
  });
}
