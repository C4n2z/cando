// Welches Training gehört zu welcher Einheit (Spec 008, Abschnitt 3)? Reine Funktionen, ohne
// Oberfläche und ohne Aufrufe. Ein Training gehört nur zu einer Einheit am selben Tag und mit
// derselben Art. Nie zu «ruhe», nie «anderes», nie unter 5 Minuten. Jedes Training und jede Einheit
// kommt höchstens einmal vor.
import { auswertungSchluessel } from './auswertung.js';
import { tageVerschieben, wocheBerechnen } from './datum.js';
import { MINDESTDAUER_SEK } from './garmin.js';
import { planPruefen } from './plan.js';
import { istObjekt } from './schritt.js';
import { kennungPruefen } from './uebung.js';

/** Einträge [{ schluessel, daten }] eines Stands «da», sonst eine leere Liste. */
const eintraegeVon = (stand) => (stand?.zustand === 'da' && Array.isArray(stand.daten) ? stand.daten.filter(istObjekt) : []);

/**
 * Einheiten der Woche von «heuteIso», die noch keine Auswertung haben und eine bekommen können:
 * Tag höchstens heute, nicht «ruhe», mit Art, gültige und am Tag nicht doppelte `id`, und unter ihrem
 * Schlüssel liegt noch kein Dokument (auch kein unlesbares: Das würde sonst überschrieben).
 * Nur, wenn die Auswertungen sicher geladen sind (`zustand: 'da'`), sonst eine leere Liste.
 * - plan: Plan-Dokument der Woche, wie im Datenspeicher
 * - auswertungen: Stand der Auswertungen, eigene: Map Schlüssel → selbst geschriebenes Dokument
 * Ergebnis: [{ datum, id, art, dauerMin, schluessel, reihenfolge, einheit }], einheit ungeprüft
 * aus dem Plan (für Titel, Schritte und Ausweichtraining).
 */
export function offeneEinheiten({ plan, heuteIso, auswertungen, eigene = new Map() }) {
  if (auswertungen?.zustand !== 'da' || !Array.isArray(auswertungen.daten)) return [];
  if (!istObjekt(plan) || !Array.isArray(plan.einheiten)) return [];
  const geprueft = planPruefen(plan, heuteIso);
  if (geprueft.zustand !== 'ok') return [];
  // Dieselbe Auswahl wie in planPruefen, damit roh und geprüft zusammenpassen
  const tage = new Set(wocheBerechnen(heuteIso).map((tag) => tag.iso));
  const roh = plan.einheiten.filter((einheit) => istObjekt(einheit) && tage.has(einheit.datum));
  const belegt = new Set([...eintraegeVon(auswertungen).map((e) => e.schluessel), ...eigene.keys()]);
  const anzahl = new Map();
  for (const einheit of geprueft.einheiten) {
    const id = kennungPruefen(einheit.id);
    if (id !== null) anzahl.set(`${einheit.datum}_${id}`, (anzahl.get(`${einheit.datum}_${id}`) ?? 0) + 1);
  }
  return geprueft.einheiten.map((einheit, reihenfolge) => {
    const id = kennungPruefen(einheit.id);
    if (id === null || einheit.datum > heuteIso || einheit.art === null || einheit.art === 'ruhe') return null;
    if (anzahl.get(`${einheit.datum}_${id}`) !== 1) return null;
    const schluessel = auswertungSchluessel(einheit.datum, id);
    if (schluessel === null || belegt.has(schluessel)) return null;
    return {
      datum: einheit.datum, id, art: einheit.art, dauerMin: einheit.dauerMin, schluessel, reihenfolge, einheit: roh[reihenfolge],
    };
  }).filter(Boolean);
}

/**
 * Kennungen bei Garmin, die schon in einer Auswertung stehen (`quelleId`), geladen oder selbst
 * geschrieben. Auch aus Dokumenten, die sonst unlesbar sind: Lieber einmal zu wenig zuordnen.
 */
export function verwendeteIds(auswertungen, eigene = new Map()) {
  const dokumente = [...eintraegeVon(auswertungen).map((e) => e.daten), ...eigene.values()];
  return new Set(dokumente.filter(istObjekt).map((d) => d.quelleId).filter((id) => typeof id === 'string'));
}

/** true, wenn heute oder gestern eine offene Einheit hat (nur dann steht ein Fehler auf der Seite). */
export function heuteOderGesternOffen(offene, heuteIso) {
  const gestern = tageVerschieben(heuteIso, -1);
  return offene.some((einheit) => einheit.datum === heuteIso || einheit.datum === gestern);
}

/**
 * Vergleich zweier möglicher Paare ohne Rechnen mit «unendlich»: Paare mit bekanntem Unterschied der
 * Dauer zuerst, der kleinere vorne. Danach die Startzeit (früher zuerst), danach die Reihenfolge der
 * Einheit im Plan, zuletzt die Kennung des Trainings. So ist das Ergebnis immer gleich.
 */
function paarVergleichen(a, b) {
  if ((a.unterschied === null) !== (b.unterschied === null)) return a.unterschied === null ? 1 : -1;
  if (a.unterschied !== null && a.unterschied !== b.unterschied) return a.unterschied - b.unterschied;
  if (a.training.start !== b.training.start) return a.training.start - b.training.start;
  if (a.einheit.reihenfolge !== b.einheit.reihenfolge) return a.einheit.reihenfolge - b.einheit.reihenfolge;
  return a.training.id < b.training.id ? -1 : 1;
}

/**
 * Ordnet Trainings Einheiten zu.
 * - trainings: [{ id, datum, art, dauerSek, start }]
 * - einheiten: aus offeneEinheiten
 * Gibt es mehrere mögliche Paare, gewinnt das mit dem kleinsten Unterschied zwischen geplanter und
 * gemachter Dauer, danach die Startzeit. Gierig: Jedes Training und jede Einheit höchstens einmal.
 * Ergebnis: [{ training, einheit }].
 */
export function zuordnen(trainings, einheiten) {
  const paare = [];
  for (const training of trainings) {
    if (training.art === 'anderes' || !(training.dauerSek >= MINDESTDAUER_SEK)) continue;
    for (const einheit of einheiten) {
      if (einheit.datum !== training.datum || einheit.art !== training.art || einheit.art === 'ruhe') continue;
      const geplant = typeof einheit.dauerMin === 'number' && einheit.dauerMin > 0 ? einheit.dauerMin * 60 : null;
      paare.push({ training, einheit, unterschied: geplant === null ? null : Math.abs(geplant - training.dauerSek) });
    }
  }
  paare.sort(paarVergleichen);
  const trainingVergeben = new Set();
  const einheitVergeben = new Set();
  const ergebnis = [];
  for (const { training, einheit } of paare) {
    if (trainingVergeben.has(training.id) || einheitVergeben.has(einheit.schluessel)) continue;
    trainingVergeben.add(training.id);
    einheitVergeben.add(einheit.schluessel);
    ergebnis.push({ training, einheit });
  }
  return ergebnis;
}
