import assert from 'node:assert/strict';
import { test } from 'node:test';
import { umgebungErkennen } from '../src/umgebung.js';
import { portBestimmen } from '../scripts/server.js';
import { seiteZusammensetzen } from '../scripts/bauen.js';

test('umgebungErkennen: ohne claude ist die Umgebung lokal', () => {
  assert.equal(umgebungErkennen({}), 'lokal');
  assert.equal(umgebungErkennen(undefined), 'lokal');
  assert.equal(umgebungErkennen({ claude: null }), 'lokal');
  assert.equal(umgebungErkennen({ claude: {} }), 'lokal');
});

test('umgebungErkennen: mit claude.use ist es das Artefakt', () => {
  assert.equal(umgebungErkennen({ claude: { use: async () => null } }), 'artefakt');
});

test('umgebungErkennen: wirft nie, auch wenn der Zugriff scheitert', () => {
  const fenster = Object.defineProperty({}, 'claude', {
    get() {
      throw new Error('kein Zugriff');
    },
  });
  assert.equal(umgebungErkennen(fenster), 'lokal');
});

test('portBestimmen: ohne PORT gilt 3001 (Kriterium 4)', () => {
  assert.equal(portBestimmen({}), 3001);
  assert.equal(portBestimmen({ PORT: '' }), 3001);
});

test('portBestimmen: PORT aus der Umgebung (Kriterium 4)', () => {
  assert.equal(portBestimmen({ PORT: '4123' }), 4123);
});

test('portBestimmen: ungültiger PORT gibt eine klare Fehlermeldung', () => {
  assert.throws(() => portBestimmen({ PORT: 'abc' }), /PORT ist keine gültige Portnummer/);
  assert.throws(() => portBestimmen({ PORT: '70000' }), /PORT/);
  assert.throws(() => portBestimmen({ PORT: '12.5' }), /PORT/);
});

test('seiteZusammensetzen: setzt CSS und JS ein, auch mit «$»', () => {
  const seite = seiteZusammensetzen('<style>/*STIL*/</style><script>/*SKRIPT*/</script>', 'a{}', 'x="$&"');
  assert.equal(seite, '<style>a{}</style><script>x="$&"</script>');
});

test('seiteZusammensetzen: verhindert, dass CSS oder JS das Tag schliessen', () => {
  const geruest = '/*STIL*/ /*SKRIPT*/';
  assert.throws(() => seiteZusammensetzen(geruest, 'a{}</style>', ''), /style/);
  assert.throws(() => seiteZusammensetzen(geruest, '', 'x="</script>"'), /script/);
});

test('seiteZusammensetzen: fehlende Marke ist ein Fehler', () => {
  assert.throws(() => seiteZusammensetzen('/*STIL*/', '', ''), /SKRIPT/);
});
