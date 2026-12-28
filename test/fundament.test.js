import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const lesen = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8');
const agenten = readdirSync(new URL('../.claude/agents/', import.meta.url));

test('alle vier Agenten sind da', () => {
  assert.deepEqual(agenten.sort(), [
    'design-review.md',
    'produkt-review.md',
    'review.md',
    'trainings-review.md',
  ]);
});

test('kein Prüf-Agent darf Dateien ändern', () => {
  for (const datei of agenten) {
    const werkzeuge = lesen(`.claude/agents/${datei}`).match(/^tools: (.+)$/m);
    assert.ok(werkzeuge, `${datei} hat keine Zeile «tools»`);
    assert.doesNotMatch(werkzeuge[1], /Edit|Write/, datei);
  }
});

test('der Entwickler-Agent darf Regeln und Mergen nicht anfassen', () => {
  const { deny } = JSON.parse(lesen('.claude/settings.json')).permissions;
  for (const sperre of [
    'Edit(/.github/**)',
    'Edit(/.claude/**)',
    'Edit(/CLAUDE.md)',
    'Edit(/docs/planungsregeln.md)',
    'Bash(gh pr merge *)',
  ]) {
    assert.ok(deny.includes(sperre), `Sperre fehlt: ${sperre}`);
  }
});

test('echte Daten sind in .gitignore gesperrt', () => {
  const regeln = lesen('.gitignore').split(/\r?\n/);
  for (const regel of ['.env', 'data/', 'export/', 'transkripte/', '*.fit', '*.csv', '*.xlsx']) {
    assert.ok(regeln.includes(regel), `Regel fehlt: ${regel}`);
  }
});
