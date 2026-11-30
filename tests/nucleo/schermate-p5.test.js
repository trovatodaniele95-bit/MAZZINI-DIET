// Design P5: Progressi, Salute, Impostazioni, Benvenuto, Costruttore e Claude (docs/revisione-apple-design.md: A11, A12, A17, C1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { migra, SCHEMA_CORRENTE } from '../../app/nucleo/migrazioni.js';

const leggi = (p) => readFileSync(new URL(`../../app/${p}`, import.meta.url), 'utf8');

test('A11: nessun font-size letterale (rem/px) né peso 500/600/700 nei CSS dei moduli P5', () => {
  for (const f of ['progressi/progressi.css', 'salute/salute.css', 'impostazioni/impostazioni.css', 'costruttore/costruttore.css', 'claude/claude.css']) {
    const css = leggi(f);
    assert.doesNotMatch(css, /font-size:\s*[\d.]+(rem|px)/, `${f}: font-size letterale`);
    assert.doesNotMatch(css, /font-weight:\s*(500|600|650|700)\b/, `${f}: peso letterale`);
  }
});

test('C1: le tacche e i valori del grafico seguono il testo dinamico (token in rem)', () => {
  const css = leggi('progressi/progressi.css');
  assert.match(css, /\.pr-grafico__tacca\s*\{[^}]*font-size:\s*var\(--md-t-/);
  assert.match(css, /\.pr-grafico__valore\s*\{[^}]*font-size:\s*var\(--md-t-/);
});

test('A12: il tema segue solo il sistema, niente ramo data-tema né script di tema', () => {
  assert.doesNotMatch(leggi('stile/token.css'), /data-tema/);
  assert.equal(existsSync(new URL('../../app/nucleo/tema-iniziale.js', import.meta.url)), false);
  assert.doesNotMatch(leggi('index.html'), /tema-iniziale/);
  assert.doesNotMatch(leggi('impostazioni/schermata.js'), /imp-h-aspetto/);
});

test('A12: la migrazione 2→3 riporta il tema ad automatico e non tocca altro', () => {
  assert.equal(SCHEMA_CORRENTE, 4);
  const { dati } = migra({ impostazioni: { tema: 'scuro', aggiustamentoKcal: 150 }, diario: {} }, 2, 3);
  assert.deepEqual(dati.impostazioni, { tema: 'auto', aggiustamentoKcal: 150 });
  assert.deepEqual(dati.diario, {});
  assert.deepEqual(migra({ profilo: { nome: 'x' } }, 2, 3).dati, { profilo: { nome: 'x' } });
});

test('A17: il benvenuto nasconde schede e azioni e le ripristina allo smontaggio', () => {
  const js = leggi('onboarding/schermata.js');
  assert.match(js, /classList\.add\('md-benvenuto'\)/);
  assert.match(js, /classList\.remove\('md-benvenuto'\)/);
  assert.match(leggi('onboarding/onboarding.css'), /body\.md-benvenuto \.md-tabbar/);
});

test('Residui: titolo Importa breve e icona errore presente', () => {
  assert.match(leggi('nucleo/registro.js'), /id: 'importa',\s+titolo: 'Importa',/);
  assert.match(leggi('nucleo/icone.js'), /^\s+errore: '/m);
  assert.doesNotMatch(leggi('nucleo/ui.js'), /ripiega su 'info'/);
});

test('C1: a testo molto grande l\'intestazione nasconde l\'etichetta di Indietro e fissa il titolo', () => {
  assert.match(leggi('stile/base.css'), /html\.md-testo-grande \.md-header__indietro span \{ display: none; \}/);
  assert.match(leggi('stile/base.css'), /html\.md-testo-grande \.md-header__titolo \{ font-size: 28px;/);
  assert.match(leggi('nucleo/main.js'), /classList\.toggle\('md-testo-grande'/);
});
