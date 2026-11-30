// Tappa 8 — integrazione sui dati reali: prompt per "Chiedi a Claude" (SPEC §5.9, §6.8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from './aiuti.js';
import { costruisciDatiPrompt } from '../../app/claude/dati.js';
import { promptAdattato, linkClaude, LIMITE_URL } from '../../app/claude/prompt.js';
import { aggiungiGiorni } from '../../app/nucleo/date.js';
import { conStatoPasto, conVociPasto, conExtra, conScelta } from '../../app/oggi/diario.js';

const cat = catalogoReale();

/** 90 giorni di misure inventate (valori lontani da qualunque persona reale). */
function misureFinte(oggi, giorni = 90) {
  const out = {};
  for (let i = 0; i < giorni; i++) {
    const d = aggiungiGiorni(oggi, -i);
    out[d] = {
      peso: 50 + (i % 7) * 0.13, vita: 60 + (i % 5) * 0.1, massaGrassa: 30 + (i % 3) * 0.1,
      passi: 12000 + i * 17, energiaAttiva: 800 + i, energiaRiposo: 1500, sonnoMin: 400 + (i % 60), forza: i % 7 === 0 ? 'su' : undefined,
    };
  }
  return out;
}

const PROFILO = { nome: 'Persona di prova', altezzaCm: 150, annoNascita: 2000, note: 'Nota di prova '.repeat(20) };

test('il prompt di ogni giornata reale della settimana (ON, tutti i pasti, extra, misure di 90 giorni) sta sotto 14.000 caratteri al livello 3', () => {
  const lunedi = '2026-11-30';
  for (let i = 0; i < 7; i++) {
    const oggi = aggiungiGiorni(lunedi, i);
    let diario = conScelta({}, oggi, { tipo: 'ON' });
    for (const slot of ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico']) diario = conStatoPasto(diario, oggi, slot, 'mangiato');
    diario = conVociPasto(diario, oggi, 'cena', [{ alimentoId: 'petto-pollo', grammi: 200, ruolo: 'B' }, { alimentoId: 'patate', grammi: 300, ruolo: 'A' }], 'manuale');
    diario = conExtra(diario, oggi, [{ id: 'x1', nome: 'Banana', voci: [{ alimentoId: 'banana', grammi: 120 }] }]);
    const dati = costruisciDatiPrompt({
      catalogo: cat, oggi, diario, misure: misureFinte(oggi), profilo: PROFILO,
      impostazioni: { aggiustamentoKcal: 150 }, domanda: 'Va bene così oppure devo cambiare qualcosa nella cena?',
    });
    const p = promptAdattato(dati);
    assert.equal(p.livello, 3, oggi);
    assert.equal(p.troncato, false);
    assert.ok(p.url.length <= LIMITE_URL, `${oggi}: ${p.url.length}`);
    assert.ok(p.url.startsWith('claude://claude.ai/new?q='));
    assert.equal(decodeURIComponent(p.url.slice('claude://claude.ai/new?q='.length)), p.testo);
    assert.ok(p.testo.includes('== ULTIMI DATI =='));
    assert.ok(p.testo.includes('giorno ON'));
    assert.ok(!/NaN|undefined/.test(p.testo), p.testo);
    assert.ok(linkClaude(p.testo, { schema: 'https' }).startsWith('https://claude.ai/new?q='));
  }
});

test('con una domanda di 20.000 caratteri il prompt reale resta nel limite e risulta troncato', () => {
  const oggi = '2026-12-03';
  const dati = costruisciDatiPrompt({ catalogo: cat, oggi, diario: {}, misure: misureFinte(oggi), profilo: PROFILO, impostazioni: {}, domanda: 'è '.repeat(10000) });
  const p = promptAdattato(dati);
  assert.ok(p.url.length <= LIMITE_URL);
  assert.equal(p.troncato, true);
  assert.equal(p.livello, 0);
});

test('V12: gli ingredienti q.b. compaiono come "q.b." e non come "0 g"', { todo: 'V12' }, () => {
  // giovedì: la pasta al tonno del menù ha l'origano q.b.
  const dati = costruisciDatiPrompt({ catalogo: cat, oggi: '2026-12-03', diario: {}, misure: {}, profilo: { nome: '' }, impostazioni: {}, domanda: '' });
  const testo = promptAdattato(dati).testo;
  assert.ok(testo.includes('Origano q.b.'), testo);
  assert.ok(!/ 0 g\b/.test(testo), testo);
});
