// Verifica che tests/fixtures/attesi.json sia coerente con i dati di prova e con lo script di riferimento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('attesi.json è aggiornato rispetto alle fixture', () => {
  const script = fileURLToPath(new URL('../fixtures/calcola-attesi.mjs', import.meta.url));
  const out = execFileSync(process.execPath, [script, '--check'], { encoding: 'utf8' });
  assert.match(out, /aggiornato/);
});
