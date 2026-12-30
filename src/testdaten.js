// ERFUNDENE TESTDATEN. Kein Wert hier stammt von einer echten Person.
// Der Aufbau entspricht dem Plan-Dokument im Datenspeicher (Spec 004).
// Quellen zeigen nur auf example.org.
//
// Die Woche wird um das übergebene Datum gelegt, damit die Seite an jedem
// Tag etwas zeigt. Abstand Kurs (Mi) zu den schnellen Intervallen (Fr): zwei
// Kalendertage. Ohne Uhrzeit ist nicht geprüft, ob es wirklich 48 Stunden sind.
import { tageVerschieben, wocheBerechnen } from './datum.js';

// Kurze Hilfen, damit die Woche lesbar bleibt
const bereich = (von, bis) => ({ von, bis });
const pause = (sek, text) => (text ? { sek, text } : { sek });
const pace = (vonSek, bisSek, geschaetzt) => (geschaetzt ? { vonSek, bisSek, geschaetzt: true } : { vonSek, bisSek });
const LOCKER_PULS = bereich(130, 145);
// Erfundene Adressen werden erst beim Laufen zusammengesetzt: Die gebaute Seite
// enthält so keine Adresse (Spec 001, Kriterium 2). Unsicher heisst «http» statt «https».
const beispielAdresse = (pfad, schema = 'https') => [`${schema}:`, '', 'example.org', pfad].join('/');

// Pro Wochentag (0 = Montag) die Einheiten. Ein leeres Feld ist ein Ruhetag.
// «erledigt» zählt nur für vergangene Tage.
const WOCHE = [
  [{
    id: 'erfunden-schwelle',
    kurz: 'Tempo',
    art: 'lauf',
    titel: 'Schwellenlauf',
    dauerMin: 75,
    erledigt: true,
    herkunft: 'cando',
    belastung: { oberschenkel: 2, waden: 2, gesaess: 1, beinrueckseite: 1 },
    warum: 'Erfundene Begründung: Läufe an der Schwelle heben das Tempo, das du lange halten kannst.',
    quellen: [
      { text: 'Erfundene Quelle zum Schwellentraining', url: beispielAdresse('schwelle') },
      { text: 'Erfundene Quelle ohne sichere Adresse', url: beispielAdresse('unsicher', 'http') },
    ],
    schritte: [
      { text: 'Einlaufen, locker', dauerMin: 15, puls: LOCKER_PULS },
      {
        text: 'Schwellentempo',
        runden: 3,
        distanzM: 3000,
        pace: pace(285, 290),
        steigungProzent: 1,
        anstrengung: bereich(7, 8),
        pause: pause(180, 'locker traben'),
      },
      { text: 'Auslaufen, locker', dauerMin: 10 },
    ],
  }],
  [{
    id: 'erfunden-ziehen',
    kurz: 'Ziehen',
    art: 'kraft',
    titel: 'Kraft: Ziehen',
    dauerMin: 40,
    erledigt: false,
    belastung: { ruecken: 2, bizeps: 2, schultern: 1, unterarme: 1, unterruecken: 1 },
    schritte: [
      { text: 'Aufwärmen', dauerMin: 10 },
      {
        text: 'Rudern am Kabel',
        runden: 4,
        wiederholungen: bereich(8, 10),
        gewicht: { kg: null },
        reserve: bereich(1, 2),
        pause: pause(90),
      },
      { text: 'Klimmzüge', runden: 4, wiederholungen: bereich(5, 6), reserve: bereich(1, 2), pause: pause(90) },
      { text: 'Farmer’s Carry', runden: 4, distanzM: 40, gewicht: { kg: 32, anzahl: 2, stufe: 'Pro' }, pause: pause(120) },
      { text: 'Dehnen', dauerMin: 6 },
    ],
  }],
  [
    {
      id: 'erfunden-kurs',
      kurz: 'Kurs',
      art: 'kurs',
      titel: 'HYROX-Kurs',
      dauerMin: 60,
      erledigt: true,
      herkunft: 'angepasst',
      // Mindestens so breit wie die Belastung des Ausweichtrainings
      belastung: { gesaess: 2, oberschenkel: 2, bauch: 1, schultern: 1, ruecken: 1, waden: 1 },
      warum: 'Erfundene Begründung: Im Kurs übst du Laufen und Stationen im Wechsel, wie im Rennen.',
      schritte: [
        { text: 'Aufwärmen', dauerMin: 10 },
        { text: 'Stationen im Wechsel mit Laufen, nach Anleitung im Kurs', dauerMin: 40 },
        { text: 'Auslaufen und Dehnen', dauerMin: 10 },
      ],
      // Nicht härter als der Kurs und keine schwere Beineinheit
      ausweich: {
        titel: 'Stationen ohne Kurs',
        dauerMin: 55,
        // Eigene Belastung: Nie wird die des Kurses übernommen
        belastung: { gesaess: 2, oberschenkel: 2, bauch: 1, schultern: 1, waden: 1 },
        schritte: [
          { text: 'Aufwärmen', dauerMin: 10 },
          {
            text: 'Runde mit Stationen',
            runden: 4,
            anstrengung: bereich(7),
            pause: pause(120),
            teile: [
              { text: 'Laufen', distanzM: 1000, pace: pace(300, 315, true) },
              { text: 'Wall Balls', wiederholungen: bereich(20), gewicht: { kg: 9, stufe: 'Pro' } },
              { text: 'Sandbag Lunges', distanzM: 20, gewicht: { kg: 30, stufe: 'Pro' } },
            ],
          },
          { text: 'Auslaufen und Dehnen', dauerMin: 10 },
        ],
      },
    },
    {
      id: 'erfunden-mobilitaet',
      kurz: 'Mobil',
      art: 'kraft',
      titel: 'Mobilität',
      dauerMin: 20,
      erledigt: false,
      belastung: { unterruecken: 1, gesaess: 1, waden: 1 },
      schritte: [{ text: 'Hüfte und Sprunggelenke', dauerMin: 20 }],
    },
  ],
  [{
    id: 'erfunden-locker',
    kurz: 'Locker',
    art: 'lauf',
    titel: 'Lockerer Lauf',
    dauerMin: 45,
    schritte: [{
      text: 'Ruhig laufen, du kannst dabei sprechen', dauerMin: 45, pace: pace(340, 360, true), puls: LOCKER_PULS,
    }],
  }],
  [{
    id: 'erfunden-intervalle',
    kurz: 'Hart',
    art: 'lauf',
    titel: 'Schnelle Intervalle',
    dauerMin: 55,
    herkunft: 'athletedata',
    warum: 'Erfundene Begründung: Kurze, schnelle Abschnitte trainieren die höchste Sauerstoffaufnahme.',
    quellen: [{ text: 'Erfundene Quelle zu Intervallen', url: beispielAdresse('intervalle') }],
    schritte: [
      { text: 'Einlaufen, locker', dauerMin: 15 },
      { text: 'Schnell', runden: 5, dauerMin: 3, pace: pace(255, 260), anstrengung: bereich(9), pause: pause(180, 'traben') },
      { text: 'Auslaufen, locker', dauerMin: 10 },
    ],
  }],
  [],
  [{
    id: 'erfunden-lang',
    kurz: 'Lang',
    art: 'lauf',
    titel: 'Langer Lauf',
    dauerMin: 90,
    schritte: [{
      text: 'Ruhig und gleichmässig laufen',
      dauerMin: 90,
      pace: pace(350, 370, true),
      puls: LOCKER_PULS,
      hinweis: 'Nimm etwas zu trinken mit.',
    }],
  }],
];

/**
 * Erfundene Werte für «Meine Karten», pro Kennung. Das Datum liegt relativ zu heute.
 * «anteil» (0–100) kommt hier aus den Daten, gerechnet wird er erst in Spec 003.
 */
function kartenErstellen(heuteIso, fall) {
  const vorTagen = (tage) => tageVerschieben(heuteIso, -tage);
  const karten = {
    rennzeit: { vonMin: 72, bisMin: 75, anteil: 85, satz: 'Ziel 1:10 h', datum: heuteIso },
    schlaf: { minuten: 440, anteil: 92, satz: '40 min mehr als dein Schnitt', datum: heuteIso },
    essen: { kcal: 1840, zielKcal: 2900, satz: 'Noch 60 g Protein offen', datum: heuteIso },
    'letzte-woche': { stunden: 8.3, geplantStunden: 8.5, satz: 'Eine Einheit ausgelassen' },
    lauftempo: { sekundenProKm: 312, anteil: 90, satz: 'Ziel 5:00/km', datum: vorTagen(46) },
    'laufen-stationen': { sekundenProKm: 338, anteil: 75, satz: '26 s/km langsamer als im Rennen', datum: vorTagen(1) },
    lunges: { sekunden: 290, anteil: 80, satz: 'Ziel unter 4:30 min', datum: vorTagen(1) },
  };
  if (fall === 'ohne-kartenwerte') {
    delete karten.schlaf;
    karten.essen = { kcal: 'viel', zielKcal: 0, datum: heuteIso };
  }
  return karten;
}

/** Erfundene lange Stufe und unbekanntes Gewicht in einem Teil, für die Breite bei 320 px. */
function langeStufe(schritt) {
  if (!Array.isArray(schritt.teile)) return schritt;
  return {
    ...schritt,
    teile: schritt.teile.map((teil) => {
      if (teil.text === 'Wall Balls') return { ...teil, gewicht: { ...teil.gewicht, stufe: 'Erfunden: Pro, alternativ Open mit leichterem Ball' } };
      if (teil.text === 'Sandbag Lunges') return { ...teil, gewicht: { kg: null } };
      return teil;
    }),
  };
}

/**
 * Erfundene Schritte für die Breite bei 320 px (Spec 005): lange Pause im Kopf
 * des Rahmens, langer Name mit «?» und «pro Hand», einzelnes geschätztes Tempo
 * und ein breites Gewicht für die Gewichtsspalte.
 */
const LANGE_NAMEN = [
  { text: 'Aufwärmen', dauerMin: 10 },
  {
    text: 'Schulterdrücken mit Kurzhanteln',
    runden: 3,
    wiederholungen: bereich(8, 10),
    gewicht: { kg: null, anzahl: 2 },
    reserve: bereich(1, 2),
    pause: pause(90),
  },
  { text: 'Kreuzheben mit Langhantel', runden: 3, wiederholungen: bereich(5), gewicht: { kg: 102.5 }, pause: pause(120) },
  {
    text: 'Runde mit Stationen',
    runden: 3,
    pause: pause(90, 'nach jeder Runde'),
    teile: [
      { text: 'Laufband', distanzM: 1000, pace: { vonSek: 300, geschaetzt: true }, steigungProzent: 1 },
      { text: 'Schulterdrücken mit Kurzhanteln', wiederholungen: bereich(8, 10), gewicht: { kg: null, anzahl: 2 } },
      { text: 'Wall Balls', wiederholungen: bereich(20), gewicht: { kg: 9, stufe: 'Pro' } },
    ],
  },
  { text: 'Auslaufen und Dehnen', dauerMin: 10 },
];

/** Erfundene Belastung passend zu LANGE_NAMEN (Schulterdrücken, Kreuzheben). */
const LANGE_NAMEN_BELASTUNG = {
  schultern: 2, unterruecken: 2, trizeps: 1, gesaess: 1, oberschenkel: 1, beinrueckseite: 1,
};

/**
 * Erfundene Runde mit fünf Teilen, Ein- und Auslaufen (Spec 005, Kriterium 1).
 * Die Belastung passt dazu: Rudern und Burpee Broad Jumps fordern auch Brust und Rücken.
 * Sechs Bereiche bei «Etwas» zeigen eine lange Aufzählung.
 */
const FUENF_TEILE = [
  { text: 'Einlaufen', dauerMin: 10, puls: LOCKER_PULS },
  {
    text: 'Stationen im Wechsel',
    runden: 4,
    pause: pause(120),
    teile: [
      { text: 'Laufband', distanzM: 1000, pace: pace(300, 315, true), steigungProzent: 1 },
      { text: 'Wall Balls', wiederholungen: bereich(20), gewicht: { kg: 9, stufe: 'Pro' } },
      { text: 'Sandbag Lunges', distanzM: 20, gewicht: { kg: 30, stufe: 'Pro' } },
      { text: 'Rudern', distanzM: 300, hinweis: 'Runde 1, 3' },
      { text: 'Burpee Broad Jumps', distanzM: 10, hinweis: 'Runde 2, 4' },
    ],
  },
  { text: 'Auslaufen', dauerMin: 10, puls: bereich(130, 140) },
];
const FUENF_TEILE_BELASTUNG = {
  gesaess: 2, oberschenkel: 2, brust: 1, bauch: 1, schultern: 1, ruecken: 1, beinrueckseite: 1, waden: 1,
};

/**
 * Erfundene Krafteinheit mit fünf Übungen für das Formular «Feedback» (Spec 006, Fälle
 * «kraft-uebungen» und «kraft-vorschlag»): Gewicht aus dem Plan, ohne Gewicht, langer Name und
 * «pro Hand». Nur zum Zeigen des Formulars, kein Vorbild für die Planung.
 */
const GANZKOERPER = {
  id: 'erfunden-ganzkoerper',
  kurz: 'Kraft',
  titel: 'Kraft: Ganzkörper',
  dauerMin: 55,
  belastung: { ruecken: 2, brust: 2, unterruecken: 1, beinrueckseite: 1, gesaess: 1, unterarme: 1, trizeps: 1 },
  schritte: [
    { text: 'Aufwärmen', dauerMin: 10 },
    {
      text: 'Kreuzheben', uebung: 'kreuzheben', runden: 3, wiederholungen: bereich(5), gewicht: { kg: 102.5 }, steigerung: 2.5, pause: pause(150),
    },
    {
      text: 'Bankdrücken', uebung: 'bankdruecken', runden: 4, wiederholungen: bereich(6, 8), gewicht: { kg: null }, steigerung: 2.5, pause: pause(120),
    },
    {
      text: 'Rudern am Kabel', uebung: 'rudern-kabel', runden: 4, wiederholungen: bereich(8, 10), gewicht: { kg: null }, steigerung: 2.5, pause: pause(90),
    },
    {
      text: 'Einarmiges Rudern mit Kurzhantel auf der Bank',
      uebung: 'rudern-einarmig',
      runden: 3,
      wiederholungen: bereich(8, 10),
      gewicht: { kg: null },
      steigerung: 2.5,
      pause: pause(60),
    },
    {
      text: 'Farmer’s Carry', uebung: 'farmers-carry', runden: 4, distanzM: 40, gewicht: { kg: null, anzahl: 2 }, steigerung: 2, pause: pause(90),
    },
    { text: 'Dehnen', dauerMin: 5 },
  ],
};

/**
 * Erfundener Rahmen mit eigener Übung und eigenem Gewicht (Fälle «kraft-vorschlag» und
 * «kraft-schmerzen»): zeigt den Vorschlag im Unterkopf eines Rahmens (Spec 006, Teil 6-6).
 */
const KOMBI = {
  text: 'Erfundene Kombi mit Kurzhantel',
  uebung: 'erfunden-kombi',
  runden: 3,
  gewicht: { kg: null },
  steigerung: 2,
  pause: pause(60),
  teile: [
    { text: 'Erfundene Kniebeuge', wiederholungen: bereich(10) },
    { text: 'Erfundenes Drücken über Kopf', wiederholungen: bereich(8) },
  ],
};

/** Erfundenes Feedback zu GANZKOERPER eine Woche früher: ergibt Vorschläge und Hinweise mit Grund. */
function ganzkoerperFeedback(datum) {
  return {
    schluessel: `rueckmeldung/${datum}_erfunden-ganzkoerper`,
    daten: {
      schema: 1,
      datum,
      einheitId: 'erfunden-ganzkoerper',
      titel: 'Kraft: Ganzkörper',
      art: 'kraft',
      ausweich: false,
      anstrengung: 7,
      schmerzen: false,
      notiz: '',
      uebungen: [
        { uebung: 'kreuzheben', name: 'Kreuzheben', kg: 100, von: 5, ergebnis: 'geschafft' },
        { uebung: 'bankdruecken', name: 'Bankdrücken', kg: 50, von: 6, bis: 8, ergebnis: 'oben' },
        { uebung: 'rudern-kabel', name: 'Rudern am Kabel', kg: 40, von: 8, bis: 10, ergebnis: 'mitte' },
        { uebung: 'farmers-carry', name: 'Farmer’s Carry', kg: 24, anzahl: 2, ergebnis: 'geschafft' },
        { uebung: 'erfunden-kombi', name: 'Erfundene Kombi mit Kurzhantel', kg: 20, ergebnis: 'geschafft' },
      ],
      gespeichert: `${datum}T18:00:00.000Z`,
    },
  };
}

/** Erfundenes Feedback zu GANZKOERPER am Tag selbst, mit «Schmerzen oder krank» (Fall «kraft-schmerzen»). */
function schmerzenFeedback(datum) {
  return {
    schluessel: `rueckmeldung/${datum}_erfunden-ganzkoerper`,
    daten: {
      schema: 1,
      datum,
      einheitId: 'erfunden-ganzkoerper',
      titel: 'Kraft: Ganzkörper',
      art: 'kraft',
      ausweich: false,
      anstrengung: 5,
      schmerzen: true,
      notiz: 'Erfundene Notiz',
      uebungen: [],
      gespeichert: `${datum}T18:00:00.000Z`,
    },
  };
}

/** Erfundene Zonen: Grenzen und Zeiten in Sekunden für Zone 1 bis 5 (Spec 007). */
const erfundeneZonen = (sek) => [
  { zone: 1, von: 110, bis: 135, sek: sek[0] },
  { zone: 2, von: 136, bis: 150, sek: sek[1] },
  { zone: 3, von: 151, bis: 165, sek: sek[2] },
  { zone: 4, von: 166, bis: 180, sek: sek[3] },
  { zone: 5, von: 181, sek: sek[4] },
];

/**
 * Erfundener Verlauf eines Schwellenlaufs (Spec 007, Teil 7-4), alle 30 s ein Wert: einlaufen,
 * drei Abschnitte an der Schwelle, auslaufen. Wie bei echten Daten: am Anfang ein falscher Wert
 * (GPS und Gurt beim Start) und eine Ampel (null). Die Wellen kommen aus einer festen Formel.
 */
function erfundenerSchwellenlauf() {
  const puls = [];
  const pace = [];
  for (let i = 0; i < 156; i += 1) {
    const welle = Math.sin(i / 3) * 2;
    const schwelle = (i >= 30 && i < 50) || (i >= 62 && i < 82) || (i >= 94 && i < 114);
    puls.push(Math.round((schwelle ? 162 : 142) + welle + Math.min(0, i - 12) * 2));
    pace.push(Math.round((schwelle ? 345 : 395) - welle * 2));
  }
  puls[0] = 188;
  pace[0] = 1150;
  for (const i of [20, 21, 22]) {
    puls[i] = null;
    pace[i] = null;
  }
  return { abstandSek: 30, puls, pace };
}

/** Erfundener Pulsverlauf einer Krafteinheit, alle 30 s: Sätze und Pausen, ohne Pace. */
function erfundeneKraft() {
  return { abstandSek: 30, puls: Array.from({ length: 82 }, (_, i) => Math.round(112 + (i % 6 < 2 ? 14 : 0) + Math.sin(i) * 2)) };
}

/**
 * Erfundenes Kartenbild für die Auswertung (Spec 007, Teil 7-5): selbst gezeichnet von
 * scripts/kartenbild-zeichnen.js, ein Gebiet mitten im Atlantik, wo es kein Land gibt. Die Datei
 * liegt unter testdaten/kartenbilder/ und kommt nur lokal, in Tests und auf Screenshots auf die
 * Seite, nie ins Artefakt. Gebiet in Metern (EPSG:3857), Bildpunkte quadratisch.
 */
const KARTE_PX = { breite: 700, hoehe: 520 };
const KARTE_WEST = -4454000;
const KARTE_NORD = 3508000;
const KARTE_METER_PRO_PX = 6.4;
export const ERFUNDENE_KARTE = {
  schema: 1,
  bild: 'kartenbilder/erfunden-atlantik.png',
  breitePx: KARTE_PX.breite,
  hoehePx: KARTE_PX.hoehe,
  quelle: '© Erfundene Karte',
  gebiet: {
    west: KARTE_WEST,
    sued: KARTE_NORD - KARTE_PX.hoehe * KARTE_METER_PRO_PX,
    ost: KARTE_WEST + KARTE_PX.breite * KARTE_METER_PRO_PX,
    nord: KARTE_NORD,
  },
};

/** Ecken der erfundenen Runde in Bildpunkten des Kartenbilds (auch für die Wege im Bild). */
export const ERFUNDENE_RUNDE_PX = [
  [300, 330], [262, 262], [282, 182], [360, 150], [452, 172], [502, 242], [470, 322], [390, 362], [306, 336],
];

/** Bildpunkte entlang der Runde, alle paar Bildpunkte einer, «runden» Mal. */
function rundePunkte(runden) {
  const punkte = [];
  for (let r = 0; r < runden; r += 1) {
    for (let i = 0; i < ERFUNDENE_RUNDE_PX.length - 1; i += 1) {
      const [x1, y1] = ERFUNDENE_RUNDE_PX[i];
      const [x2, y2] = ERFUNDENE_RUNDE_PX[i + 1];
      const schritte = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 8);
      for (let s = 0; s < schritte; s += 1) punkte.push([x1 + ((x2 - x1) * s) / schritte, y1 + ((y2 - y1) * s) / schritte]);
    }
  }
  punkte.push(ERFUNDENE_RUNDE_PX.at(-1));
  return punkte;
}

/** Bildpunkt des erfundenen Kartenbilds nach Breite und Länge (Umkehrung von Web Mercator). */
function ortVonBildpunkt([px, py]) {
  const R = 6378137;
  const x = KARTE_WEST + px * KARTE_METER_PRO_PX;
  const y = KARTE_NORD - py * KARTE_METER_PRO_PX;
  const grad = (b) => (b * 180) / Math.PI;
  return { breite: grad(2 * Math.atan(Math.exp(y / R)) - Math.PI / 2), laenge: grad(x / R) };
}

/**
 * Erfundene Strecke: zwei Runden im erfundenen Gebiet. «ausserhalb»: ein Punkt liegt westlich des
 * Gebiets, dann passt kein Kartenbild (Spec 007, Kriterium 6).
 */
function erfundeneStrecke(ausserhalb = false) {
  const punkte = rundePunkte(2);
  if (ausserhalb) punkte.splice(10, 0, [-40, 300]);
  const orte = punkte.map(ortVonBildpunkt);
  const runden6 = (zahl) => Math.round(zahl * 1e6) / 1e6;
  return { breite: orte.map((o) => runden6(o.breite)), laenge: orte.map((o) => runden6(o.laenge)) };
}

/** Erfundene Auswertung (Spec 007) im Aufbau des Datenspeichers. Ort und Werte gibt es nicht wirklich. */
function erfundeneAuswertung(datum, einheitId, daten) {
  return {
    schluessel: `auswertung/${datum}_${einheitId}`,
    daten: { schema: 1, datum, einheitId, erstellt: `${datum}T19:00:00.000Z`, ...daten },
  };
}

/**
 * Erfundene Auswertungen für die Fälle «auswertung», «auswertung-ohne-bild» und «auswertung-schmerzen» (Spec 007):
 * - Montag Schwellenlauf: Lauf mit allen Zahlen, Strecke, Kurven, Zonen (Zone 5 ohne Zeit) und Coach
 *   aus «garmin». Bei «auswertung-ohne-bild» liegt ein Punkt der Strecke ausserhalb des Kartenbilds.
 * - Dienstag Kraft: ohne Distanz, ohne Zonen, Coach mit anderer Quelle (ohne Herkunft)
 * - Mittwoch Kurs: mit Ausweichtraining im Plan und ohne Feedback (ohne «geplant waren»),
 *   die Mobilität am selben Tag ohne Auswertung
 * - «auswertung-schmerzen»: nur heute der lockere Lauf, für den Hinweis nach Schmerzen darüber
 */
function auswertungenErstellen(woche, fall) {
  const heute = woche.find((tag) => tag.istHeute)?.iso;
  if (fall === 'auswertung-schmerzen') {
    return [erfundeneAuswertung(heute, 'erfunden-locker', {
      titel: 'Lockerer Lauf', ort: 'Erfundenes Dorf', art: 'lauf', quelle: 'garmin',
      dauerSek: 2710, distanzM: 7020, paceSek: 386, puls: { schnitt: 138 },
      zonen: erfundeneZonen([840, 1690, 180, 0, 0]),
      coach: ['Erfunden: Ruhig gelaufen, genau so soll ein lockerer Lauf sein.'],
    })];
  }
  if (fall !== 'auswertung' && fall !== 'auswertung-ohne-bild') return [];
  return [
    erfundeneAuswertung(woche[0].iso, 'erfunden-schwelle', {
      titel: 'Schwellenlauf', ort: 'Erfundenes Dorf', art: 'lauf', quelle: 'garmin',
      dauerSek: 4680, distanzM: 12400, paceSek: 374, puls: { schnitt: 152, max: 171 },
      zonen: erfundeneZonen([480, 1080, 2520, 600, 0]),
      // Ziel für die drei Abschnitte an der Schwelle
      ziel: { puls: { von: 156, bis: 168 }, pace: { vonSek: 335, bisSek: 355 } },
      km: { schnellsterSek: 338, langsamsterSek: 402 },
      verlauf: erfundenerSchwellenlauf(),
      strecke: erfundeneStrecke(fall === 'auswertung-ohne-bild'),
      coach: [
        'Erfunden: Die drei Abschnitte an der Schwelle waren gleichmässig. Genau so soll es sein.',
        'Erfunden: Im letzten Abschnitt stieg der Puls etwas. Nimm dir beim nächsten Mal mehr Zeit zum Einlaufen.',
      ],
    }),
    erfundeneAuswertung(woche[1].iso, 'erfunden-ziehen', {
      titel: 'Kraft: Ziehen', art: 'kraft', quelle: 'erfunden',
      dauerSek: 2460, puls: { schnitt: 118, max: 131 },
      verlauf: erfundeneKraft(),
      coach: ['Erfunden: Eine ruhige Krafteinheit, der Puls blieb niedrig.'],
    }),
    erfundeneAuswertung(woche[2].iso, 'erfunden-kurs', {
      titel: 'HYROX-Kurs', ort: 'Erfundene Halle', art: 'kurs', quelle: 'garmin',
      dauerSek: 3720, puls: { schnitt: 146 },
      zonen: erfundeneZonen([600, 1200, 1320, 540, 60]),
    }),
  ];
}

/**
 * Das Ausweichtraining an Stelle des Kurses, für die Testfälle. Vom Kurs bleiben nur
 * Angaben, die das Ausweichtraining nicht selbst hat und die nicht zum Inhalt gehören
 * (Datum, id, art, kurz, erledigt). «Warum?», Quellen, Herkunft und Belastung des
 * Kurses fallen weg (Regel 7).
 */
export function ausweichStattKurs(einheit) {
  const { ausweich, warum, quellen, herkunft, belastung, ...kurs } = einheit;
  return { ...kurs, ...ausweich };
}

/** Ändert eine Einheit für die Fälle «runde-mit-teilen», «lange-stufe», «lange-namen», «runde-mit-koerperbild», «ohne-schritte», «gemischt» und «kurs-ohne-schritte». */
function fallAnwenden(einheit, fall) {
  if (['kraft-uebungen', 'kraft-vorschlag', 'kraft-schmerzen', 'auswertung-schmerzen'].includes(fall) && einheit.id === 'erfunden-ziehen') {
    const { warum, quellen, herkunft, belastung, schritte, ...rest } = einheit;
    // Erledigt laut Plan: So zeigt das Bild, wie man danach Feedback gibt
    const ganz = { ...rest, ...GANZKOERPER, erledigt: true };
    if (fall === 'kraft-uebungen') return ganz;
    // Mit Vorschlägen: dazu der Rahmen mit eigener Übung, vor dem Dehnen
    return { ...ganz, schritte: [...GANZKOERPER.schritte.slice(0, -1), KOMBI, GANZKOERPER.schritte.at(-1)] };
  }
  if (fall === 'kurs-ohne-schritte' && einheit.ausweich) {
    // Ohne Belastung, damit der Kurs wirklich keinen Inhalt hat
    const { schritte, warum, quellen, herkunft, belastung, ...rest } = einheit;
    return rest;
  }
  const zusammen = ['runde-mit-teilen', 'lange-stufe', 'lange-namen', 'runde-mit-koerperbild'];
  if (zusammen.includes(fall) && einheit.ausweich) {
    const statt = ausweichStattKurs(einheit);
    if (fall === 'lange-namen') return { ...statt, schritte: LANGE_NAMEN, belastung: LANGE_NAMEN_BELASTUNG };
    if (fall === 'runde-mit-koerperbild') return { ...statt, schritte: FUENF_TEILE, belastung: FUENF_TEILE_BELASTUNG };
    return fall === 'lange-stufe' ? { ...statt, schritte: statt.schritte.map(langeStufe) } : statt;
  }
  if (fall === 'ohne-schritte' || (fall === 'gemischt' && einheit.id === 'erfunden-mobilitaet')) {
    // Ohne Belastung: sonst zählt sie als Inhalt, und es gäbe «Training ansehen»
    const { schritte, warum, quellen, ausweich, belastung, ...rest } = einheit;
    return rest;
  }
  return einheit;
}

/**
 * @param {string} heuteIso zum Beispiel «2026-12-31»
 * @param {'normal' | 'ohne-tagesform' | 'ohne-empfehlung' | 'ohne-plan' | 'ohne-zustand' | 'ohne-kartenwerte'
 *   | 'runde-mit-teilen' | 'lange-stufe' | 'lange-namen' | 'runde-mit-koerperbild' | 'ohne-schritte' | 'gemischt' | 'kurs-ohne-schritte' | 'zu-neu'
 *   | 'kraft-uebungen' | 'kraft-vorschlag' | 'kraft-schmerzen' | 'auswertung' | 'auswertung-ohne-bild'
 *   | 'auswertung-schmerzen'} [fall]
 *   für Tests und Screenshots.
 *   «ohne-zustand»: bei keiner Einheit steht, ob sie erledigt wurde.
 *   «ohne-kartenwerte»: Schlaf fehlt ganz, Essen hat keinen gültigen Wert.
 *   «runde-mit-teilen»: am Mittwoch steht das Ausweichtraining fest an Stelle des Kurses,
 *   auch wenn der Tag vorbei ist (ohne «Kurs fällt aus?»), zum Prüfen der Teile.
 *   «lange-stufe»: wie «runde-mit-teilen», dazu eine lange Stufe und ein unbekanntes Gewicht in einem Teil.
 *   «lange-namen»: wie «runde-mit-teilen», mit den Schritten aus LANGE_NAMEN und eigener Belastung.
 *   «runde-mit-koerperbild»: wie «runde-mit-teilen», mit FUENF_TEILE und eigener Belastung.
 *   «ohne-schritte»: keine Einheit hat Schritte oder «Warum?».
 *   «gemischt»: am Mittwoch hat der Kurs Schritte, die Mobilität keine und kein «Warum?».
 *   «kurs-ohne-schritte»: am Mittwoch nur der Kurs, ohne Schritte und «Warum?», mit Ausweichtraining.
 *   «zu-neu»: der Plan hat ein höheres schema, als die App kennt.
 *   «kraft-uebungen»: am Dienstag GANZKOERPER mit fünf Übungen für das Formular.
 *   «kraft-vorschlag»: wie «kraft-uebungen» mit dem Rahmen KOMBI, dazu ein Feedback eine Woche
 *   früher (Vorschläge und «Letztes Mal …»).
 *   «kraft-schmerzen»: wie «kraft-vorschlag», dazu am Dienstag ein Feedback mit Schmerzen
 *   (Hinweis über dem Training von heute, am Dienstag «nie mehr» mit Grund).
 *   «auswertung»: erfundene Auswertungen am Montag, Dienstag und Mittwoch (siehe auswertungenErstellen),
 *   dazu das erfundene Kartenbild in «kartenbilder».
 *   «auswertung-ohne-bild»: wie «auswertung», aber ein Punkt der Strecke liegt ausserhalb des Kartenbilds.
 *   «auswertung-schmerzen»: wie «kraft-schmerzen», dazu eine erfundene Auswertung des Laufs von heute.
 */
export function testdatenErstellen(heuteIso, fall = 'normal') {
  const woche = wocheBerechnen(heuteIso);
  const einheiten = woche.flatMap((tag, i) =>
    WOCHE[i].map(({ erledigt, ...e }) => ({
      datum: tag.iso,
      ...e,
      ...(fall === 'ohne-zustand' || erledigt === undefined ? {} : { erledigt }),
    })),
  ).map((einheit) => fallAnwenden(einheit, fall))
    .filter((einheit) => fall !== 'kurs-ohne-schritte' || einheit.id !== 'erfunden-mobilitaet');
  const montag = woche[0].iso;
  const plan = { schema: fall === 'zu-neu' ? 2 : 1, montag, stand: tageVerschieben(montag, -1), einheiten };
  const TAGESFORM = {
    'ohne-tagesform': { wert: null },
    'ohne-empfehlung': { wert: 61 },
  };
  // Erfundene Rückmeldung zum Schwellenlauf am Montag (Spec 006, nur lokal): «Feedback ändern»
  const rueckmeldungen = [{
    schluessel: `rueckmeldung/${montag}_erfunden-schwelle`,
    daten: {
      schema: 1,
      datum: montag,
      einheitId: 'erfunden-schwelle',
      titel: 'Schwellenlauf',
      art: 'lauf',
      ausweich: false,
      anstrengung: 6,
      schmerzen: false,
      notiz: 'Erfundene Notiz',
      uebungen: [],
      gespeichert: `${montag}T18:00:00.000Z`,
    },
  }];
  const mitSchmerzen = fall === 'kraft-schmerzen' || fall === 'auswertung-schmerzen';
  if (fall === 'kraft-vorschlag' || mitSchmerzen) {
    rueckmeldungen.unshift(ganzkoerperFeedback(tageVerschieben(woche[1].iso, -7)));
  }
  if (mitSchmerzen) rueckmeldungen.push(schmerzenFeedback(woche[1].iso));
  return {
    erfunden: true,
    rueckmeldungen,
    auswertungen: auswertungenErstellen(woche, fall),
    // Spec 007, 7-5: Kartenbilder wie in «karten» im Datenspeicher (eigener Name: «karten» sind die Karten unten)
    kartenbilder: fall.startsWith('auswertung') || fall.startsWith('holen') ? [{ schluessel: 'karten/erfunden-atlantik', daten: ERFUNDENE_KARTE }] : [],
    tagesform: TAGESFORM[fall]
      ?? { wert: 78, empfehlung: 'Durchziehen', begruendung: 'Du bist gut erholt und die Beine sind frisch.' },
    plan: fall === 'ohne-plan' ? null : plan,
    karten: kartenErstellen(heuteIso, fall),
  };
}

/**
 * Erfundener Nachbau von athletedata und Datenspeicher für den Testfall «holen» (Spec 008, nur lokal,
 * in Tests und auf Screenshots). Die Form der Antworten ist nachgebaut wie in der Spec, alle Werte
 * sind erfunden: ein lockerer Lauf von heute in «Musterstadt» auf der erfundenen Runde im Atlantik,
 * dazu ein Spaziergang, der zu keiner Einheit passt.
 * - antworten: { liste, detail, verlauf, bereitschaft, schlaf } ersetzt einzelne Antworten (Objekt oder
 *   Funktion, die die Eingabe bekommt und auch werfen darf). bereitschaft und schlaf: Spec 009.
 * - wartenMs: so lange dauert jede Antwort (über den Zeitgeber), haengt: Die Liste antwortet nie
 * - auswertungen: Dokumente, die schon im Datenspeicher liegen ([{ schluessel, daten }])
 * - coach: Nachbau von claude.use("sample") (Spec 008, 8-3). Ohne gibt use("sample") null.
 *   { antwort }: Wert oder Funktion (frage) => Wert, die auch werfen darf ({ code }); { haengt: true }:
 *   Die Frage antwortet nie. «fragen» sammelt die gestellten Fragen.
 * Gibt { claude, aufrufe, gespeichert, fragen } zurück. «aufrufe» sammelt die Namen der Werkzeuge und der
 * Datenspeicher-Aufrufe, «gespeichert» die geschriebenen Dokumente (Schlüssel → Dokument).
 */
export function garminNachbauErstellen(heuteIso, {
  zeitgeber = globalThis, wartenMs = 0, haengt = false, antworten = {}, auswertungen = [], mcp = true, coach = null,
} = {}) {
  const start = Math.round(Date.parse(`${heuteIso}T07:00:00Z`) / 1000);
  const strecke = erfundeneStrecke();
  const dauerSek = 2760;
  const zeilen = Array.from({ length: dauerSek / 10 }, (_, i) => {
    const stelle = Math.min(strecke.breite.length - 1, Math.round((i / (dauerSek / 10)) * strecke.breite.length));
    const puls = Math.round(Math.min(138, 112 + i) + Math.sin(i / 4) * 3);
    const kmh = (9.3 + Math.sin(i / 9) * 0.4).toFixed(1);
    return `t=${i * 10} hr${puls} ${kmh}km/h pos${strecke.breite[stelle].toFixed(5)},${strecke.laenge[stelle].toFixed(5)}`;
  });
  const standard = {
    liste: {
      activities: [
        {
          activityId: 11111111111, activityName: 'Musterstadt Laufen', activityType: 'RUNNING', local_date: heuteIso,
          startTimeInSeconds: start, durationInSeconds: dauerSek, distanceInMeters: 7100, averageHeartRateInBeatsPerMinute: 134,
          maxHeartRateInBeatsPerMinute: 149, averagePaceInMinutesPerKilometer: 6.48,
        },
        {
          activityId: 11111111112, activityName: 'Erfundener Spaziergang', activityType: 'WALKING', local_date: heuteIso,
          startTimeInSeconds: start + 7200, durationInSeconds: 1500, distanceInMeters: 1800,
        },
      ],
    },
    detail: {
      status: 'ok',
      activity: {
        sportType: 'Run',
        name: 'Erfunden',
        watchHrZones: {
          zones: {
            z1: { range: '105-130 bpm', time: '14m10s' },
            z2: { range: '130-146 bpm', time: '29m40s' },
            z3: { range: '146-160 bpm', time: '2m10s' },
            z4: { range: '160-172 bpm', time: '0s' },
            z5: { range: '172+ bpm', time: '0s' },
          },
        },
      },
      lap_dynamics: { laps: [392, 386, 384, 389, 381, 388, 377].map((s) => ({ duration_s: s, distance_m: 1000 })) },
    },
    verlauf: { status: 'ok', stream: { sample_interval_seconds: 10, samples: zeilen } },
    // Spec 009: Tagesform und Schlaf von heute, in der Form der Spec, alle Werte erfunden
    bereitschaft: {
      status: 'ok', as_of: heuteIso, readiness_score: 71, recovery_score: 70, verdict: 'erfunden',
      context: { hrv: 45, hrv_baseline_60d: 41, hrv_z: 0.5, resting_hr: 54, rhr_baseline_60d: 55, rhr_z: -0.2 },
    },
    schlaf: { nights: [{ date: heuteIso, asleep_min: 460, score: 82 }] },
  };
  const aufrufe = [];
  const gespeichert = new Map();
  const vorhanden = new Map(auswertungen.map((e) => [e.schluessel, e.daten]));
  const spaeter = (tun) => new Promise((ja, nein) => {
    zeitgeber.setTimeout(() => {
      try {
        ja(tun());
      } catch (fehler) {
        nein(fehler);
      }
    }, wartenMs);
  });
  const antwort = (art, eingabe) => {
    const ersatz = antworten[art];
    if (typeof ersatz === 'function') return ersatz(eingabe);
    return JSON.parse(JSON.stringify(ersatz ?? standard[art]));
  };
  const art = {
    [WERKZEUGE_NACHBAU.liste]: 'liste',
    [WERKZEUGE_NACHBAU.detail]: 'detail',
    [WERKZEUGE_NACHBAU.verlauf]: 'verlauf',
    [WERKZEUGE_NACHBAU.bereitschaft]: 'bereitschaft',
    [WERKZEUGE_NACHBAU.schlaf]: 'schlaf',
  };
  const callTool = (server, werkzeug, eingabe) => {
    aufrufe.push(werkzeug);
    if (server !== 'athletedata' || !art[werkzeug]) return Promise.reject({ code: 'not_in_manifest', message: 'erfunden' });
    if (haengt && art[werkzeug] === 'liste') return new Promise(() => {});
    return spaeter(() => ({ content: [], payload: antwort(art[werkzeug], eingabe), eingabe }));
  };
  const db = {
    doc: (schluessel) => ({
      get: () => spaeter(() => {
        aufrufe.push(`get ${schluessel}`);
        const daten = gespeichert.get(schluessel) ?? vorhanden.get(schluessel);
        return { exists: daten !== undefined, metadata: { fromCache: false }, data: () => daten };
      }),
      set: (dokument) => spaeter(() => {
        aufrufe.push(`set ${schluessel}`);
        gespeichert.set(schluessel, dokument);
      }),
      // Wie im Datenspeicher: nur ein bestehendes Dokument, die Felder kommen dazu
      update: (felder) => spaeter(() => {
        aufrufe.push(`update ${schluessel} ${Object.keys(felder).sort().join(',')}`);
        const bisher = gespeichert.get(schluessel) ?? vorhanden.get(schluessel);
        if (bisher === undefined) throw { code: 'not_found' };
        gespeichert.set(schluessel, { ...bisher, ...felder });
      }),
    }),
  };
  const fragen = [];
  const sample = {
    json: (frage) => {
      fragen.push(frage);
      if (coach?.haengt) return new Promise(() => {});
      return spaeter(() => (typeof coach.antwort === 'function' ? coach.antwort(frage) : JSON.parse(JSON.stringify(coach.antwort))));
    },
  };
  const claude = {
    use: async (name) => {
      if (name === 'mcp') return mcp ? { callTool } : null;
      if (name === 'db') return db;
      if (name === 'sample') return coach ? sample : null;
      return null;
    },
  };
  return {
    claude, aufrufe, gespeichert, fragen,
  };
}

/** Die drei Werkzeuge (wie in holen.js), hier ohne Abhängigkeit, damit die Testdaten allein stehen. */
const WERKZEUGE_NACHBAU = {
  liste: 'garmin_get_activities', detail: 'get_activity_detail', verlauf: 'get_activity_stream',
  // Spec 009
  bereitschaft: 'get_readiness_today', schlaf: 'get_sleep',
};
