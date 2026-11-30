import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { costruisciDatiPrompt, alimentiPerRuolo } from '../../app/claude/dati.js';
import { costruisciPrompt, promptAdattato, DOMANDE_RAPIDE, DOMANDE_PREDEFINITE, LIMITE_URL } from '../../app/claude/prompt.js';

const cat = catalogoProva();
const OGGI = '2026-11-30';
const SLOT = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];
const giornoMangiato = () => ({ pasti: Object.fromEntries(SLOT.map((s) => [s, { stato: 'mangiato' }])) });
const diario = { '2026-11-23': giornoMangiato(), '2026-11-24': giornoMangiato(), '2026-11-25': giornoMangiato(), '2026-11-26': giornoMangiato() };
const misure = { '2026-11-16': { peso: 71 }, '2026-11-17': { peso: 71 }, '2026-11-23': { peso: 70.6, vita: 80 }, '2026-11-24': { peso: 70.6 } };
const base = { catalogo: cat, oggi: OGGI, diario, misure, profilo: { nome: 'Prova' }, impostazioni: {}, domanda: '' };

test('modalità settimana: statistiche, aderenza e peso nel testo', () => {
  const dati = costruisciDatiPrompt({ ...base, modalita: 'settimana' });
  const t = costruisciPrompt(dati);
  assert.ok(t.includes('== SETTIMANE =='));
  assert.ok(t.includes('Sett. dal 23/11:'));
  assert.ok(t.includes('4 giorni registrati (0 ON)'));
  assert.ok(t.includes('aderenza 100%'));
  assert.ok(t.includes('Peso medio 70,6 kg') || t.includes('peso medio 70,6 kg'));
  assert.ok(t.includes('Sett. dal 30/11: nessun pasto segnato'));
  assert.ok(t.includes(DOMANDE_PREDEFINITE.settimana));
  assert.ok(!t.includes('== PASTI =='));
});

test('modalità stasera: rimanente calcolato dal codice e dispensa', () => {
  const dati = costruisciDatiPrompt({ ...base, modalita: 'stasera', dispensa: [{ alimentoId: 'zucchine', grammi: 500 }, { alimentoId: 'sconosciuto', grammi: 10 }] });
  const mangiato = dati.totaliMangiato.kcal;
  const [a, b] = dati.obiettivi.kcal;
  assert.deepEqual(dati.rimanente.kcal, [Math.max(0, Math.round(a - mangiato)), Math.max(0, Math.round(b - mangiato))]);
  const t = costruisciPrompt(dati);
  assert.ok(t.includes('== RIMANENTE OGGI =='));
  assert.ok(t.includes('In dispensa: Zucchine') || /In dispensa: .*500/.test(t));
  assert.ok(t.includes('== PASTI =='));
});

test('modalità ricetta: richiesta, formato JSON e solo id esistenti', () => {
  const dati = costruisciDatiPrompt({ ...base, modalita: 'ricetta', richiesta: { ingredienti: ['zucchine', 'tonno'], tempoMin: 20, tipo: 'ON', pasto: 'cena' } });
  const t = costruisciPrompt(dati);
  assert.ok(t.includes('Pasto: cena di un giorno ON'));
  assert.ok(t.includes('Ingredienti che ho: zucchine, tonno'));
  assert.ok(t.includes('Tempo massimo: 20 minuti'));
  assert.ok(t.includes('blocco ```json'));
  assert.ok(!t.includes('== PASTI =='));
  const gruppi = alimentiPerRuolo(cat);
  const tutti = Object.values(gruppi).flat();
  assert.equal(new Set(tutti).size, cat.alimenti.size); // ogni alimento una sola volta
  for (const id of gruppi.A) assert.ok(cat.piano.tabelle.A.some((x) => x.alimentoId === id));
  assert.ok(t.includes(`B: ${gruppi.B.join(', ')}`));
  assert.ok(promptAdattato(dati, { limite: LIMITE_URL }).url.length <= LIMITE_URL);
});

test('con le liste vere dell\'app il prompt della ricetta entra nel limite dell\'URL', async () => {
  const { readFileSync } = await import('node:fs');
  const alimenti = JSON.parse(readFileSync(new URL('../../app/dati/alimenti.json', import.meta.url), 'utf8'));
  const piano = JSON.parse(readFileSync(new URL('../../app/dati/piano.json', import.meta.url), 'utf8'));
  const g = alimentiPerRuolo({ alimenti: new Map(alimenti.map((a) => [a.id, a])), piano });
  const t = costruisciPrompt({ ...costruisciDatiPrompt({ ...base, modalita: 'ricetta' }), alimenti: g });
  assert.ok(t.length < 6000, `lunghezza ${t.length}`);
});

test('modalità predefinita invariata e domande rapide coerenti', () => {
  const dati = costruisciDatiPrompt(base);
  assert.equal(dati.modalita, undefined);
  assert.ok(costruisciPrompt(dati).includes('== PASTI =='));
  assert.equal(DOMANDE_RAPIDE.length, 4);
  for (const d of DOMANDE_RAPIDE) assert.ok(['giornata', 'settimana', 'stasera', 'ricetta'].includes(d.modalita) && d.domanda);
});

test('W14: il prompt riporta l\'acqua del giorno e sparisce al livello 0', () => {
  const dati = costruisciDatiPrompt({ catalogo: cat, oggi: '2026-11-30', diario: {}, valori: { acqua: { '2026-11-30': 1500 } } });
  assert.match(costruisciPrompt(dati, { livello: 3 }), /Acqua: 1,5 L su 2,5 L/);
  assert.doesNotMatch(costruisciPrompt(dati, { livello: 0 }), /Acqua:/);
});
