import { umgebungErkennen } from './umgebung.js';

// Spec 001 braucht noch nichts von Claude. Die Umgebung wird nur vermerkt,
// damit spätere Specs darauf aufbauen können.
document.documentElement.dataset.umgebung = umgebungErkennen(globalThis);
