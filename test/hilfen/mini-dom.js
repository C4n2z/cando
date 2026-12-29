// Kleine Nachbildung des Browser-DOM für Tests, ohne zusätzliches Paket.
// Sie kann nur, was CanDo braucht. Wer HTML einsetzen will (innerHTML und
// Verwandte), bekommt einen Fehler: So fällt jede Verletzung von Kriterium 8 auf.

class TextKnoten {
  constructor(text) {
    this.text = String(text);
  }

  get textContent() {
    return this.text;
  }
}

/** Element mit dem Fokus, wie document.activeElement. */
let fokussiert = null;

class Element {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.kinder = [];
    this.attribute = new Map();
    this.zuhoerer = new Map();
    this.hidden = false;
    this.type = '';
    this.dataset = {};
    // Nur CSS-Variablen, wie style.setProperty('--name', wert)
    const stile = new Map();
    this.style = {
      setProperty: (name, wert) => stile.set(name, String(wert)),
      getPropertyValue: (name) => stile.get(name) ?? '',
    };
    const klassen = new Set();
    this.klassen = klassen;
    this.classList = {
      add: (...namen) => namen.forEach((n) => klassen.add(n)),
      remove: (...namen) => namen.forEach((n) => klassen.delete(n)),
      contains: (name) => klassen.has(name),
      toggle: (name, an = !klassen.has(name)) => (an ? klassen.add(name) : klassen.delete(name), an),
    };
  }

  get className() {
    return [...this.klassen].join(' ');
  }

  set className(wert) {
    this.klassen.clear();
    String(wert).split(/\s+/).filter(Boolean).forEach((n) => this.klassen.add(n));
  }

  get id() {
    return this.getAttribute('id') ?? '';
  }

  set id(wert) {
    this.setAttribute('id', wert);
  }

  get children() {
    return this.kinder.filter((k) => k instanceof Element);
  }

  get textContent() {
    return this.kinder.map((k) => k.textContent).join('');
  }

  set textContent(wert) {
    this.kinder = [new TextKnoten(wert ?? '')];
  }

  set innerHTML(_wert) {
    throw new Error('innerHTML ist verboten (Kriterium 8)');
  }

  set outerHTML(_wert) {
    throw new Error('outerHTML ist verboten (Kriterium 8)');
  }

  insertAdjacentHTML() {
    throw new Error('insertAdjacentHTML ist verboten (Kriterium 8)');
  }

  append(...knoten) {
    for (const k of knoten) {
      const neu = typeof k === 'string' ? new TextKnoten(k) : k;
      neu.eltern = this;
      this.kinder.push(neu);
    }
  }

  replaceChildren(...knoten) {
    this.kinder = [];
    this.append(...knoten);
  }

  setAttribute(name, wert) {
    this.attribute.set(name, String(wert));
  }

  getAttribute(name) {
    return this.attribute.has(name) ? this.attribute.get(name) : null;
  }

  removeAttribute(name) {
    this.attribute.delete(name);
  }

  addEventListener(art, funktion) {
    if (!this.zuhoerer.has(art)) this.zuhoerer.set(art, []);
    this.zuhoerer.get(art).push(funktion);
  }

  click() {
    for (const f of this.zuhoerer.get('click') ?? []) f({ type: 'click', target: this, preventDefault() {} });
  }

  /** Löst ein Ereignis wie «input» an diesem Element aus (für Tests). */
  ausloesen(art) {
    for (const f of this.zuhoerer.get(art) ?? []) f({ type: art, target: this, preventDefault() {} });
  }

  /** Fokus wie im Browser; die Optionen (zum Beispiel preventScroll) stehen danach in «fokusOptionen». */
  focus(optionen) {
    fokussiert = this;
    this.fokusOptionen = optionen ?? null;
  }

  /** Merkt sich jeden Aufruf mit seinen Optionen in «gescrollt» (für Tests). */
  scrollIntoView(optionen) {
    this.gescrollt ??= [];
    this.gescrollt.push(optionen ?? null);
  }

  /** true, wenn «knoten» dieses Element selbst ist oder darin steht. */
  contains(knoten) {
    return knoten === this || this.finden((e) => e === knoten).length > 0;
  }

  /** Nächstes Element ab diesem nach oben, das passt. Kann nur «[hidden]». */
  closest(auswahl) {
    if (auswahl !== '[hidden]') throw new Error(`closest kann nur [hidden], nicht ${auswahl}`);
    for (let e = this; e instanceof Element; e = e.eltern) if (e.hidden) return e;
    return null;
  }

  /** Alle Nachfahren, die die Bedingung erfüllen (für Tests). */
  finden(bedingung) {
    const treffer = [];
    for (const kind of this.children) {
      if (bedingung(kind)) treffer.push(kind);
      treffer.push(...kind.finden(bedingung));
    }
    return treffer;
  }
}

/**
 * Dokument mit je einem leeren Element pro Kennung, wie im Gerüst src/index.html.
 * @param {string[]} kennungen
 */
export function dokumentErstellen(kennungen) {
  fokussiert = null;
  const body = new Element('body');
  for (const kennung of kennungen) {
    const e = new Element('div');
    e.id = kennung;
    body.append(e);
  }
  const zuhoerer = new Map();
  return {
    body,
    documentElement: { dataset: {} },
    visibilityState: 'visible',
    addEventListener(art, funktion) {
      if (!zuhoerer.has(art)) zuhoerer.set(art, []);
      zuhoerer.get(art).push(funktion);
    },
    /** Löst ein Ereignis am Dokument aus, zum Beispiel «visibilitychange» (für Tests). */
    ausloesen(art) {
      for (const f of zuhoerer.get(art) ?? []) f({ type: art });
    },
    createElement: (tag) => new Element(tag),
    // Für SVG: gleiches Element, merkt sich den Namensraum (für Tests)
    createElementNS: (namensraum, tag) => Object.assign(new Element(tag), { namespaceURI: namensraum }),
    getElementById: (kennung) => body.finden((e) => e.id === kennung)[0] ?? null,
    get activeElement() {
      return fokussiert;
    },
  };
}

/** Alle id="…" aus einem HTML-Text. */
export function kennungenAus(html) {
  return [...html.matchAll(/\sid="([^"]+)"/g)].map((t) => t[1]);
}
