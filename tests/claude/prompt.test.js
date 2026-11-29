import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attesi } from '../aiuti/fixture.js';
import { costruisciPrompt, linkClaude, promptAdattato, LIMITE_URL } from '../../app/claude/prompt.js';

const C10 = attesi().C10_datiPrompt;

/** Copia profonda di C10 con la domanda indicata. */
const conDomanda = (domanda) => ({ ...structuredClone(C10), domanda });

test('C10: il testo contiene le sezioni e i valori attesi', () => {
  const t = costruisciPrompt(C10);
  for (const atteso of [
    '== GIORNATA ==', 'giorno ON', 'Totale mangiato: 2.475 kcal', 'Peso: 28/11 70,4 kg',
    '== ULTIMI DATI ==', '== DOMANDA ==', C10.domanda,
    'Ciao Claude! Sono Daniele e uso l\'app Mazzini Diet',
    '[mangiato] Colazione: 366 kcal · P 18,3 · C 40,5 · G 12,6 · Fibre 11,9',
    'Rispetto agli obiettivi (previsto): kcal sotto · proteine sopra · carboidrati ok · grassi ok · fibre ok',
    'Suggerimento dell\'app: Perfetto: non cambiare nulla',
  ]) {
    assert.ok(t.includes(atteso), `manca: ${atteso}`);
  }
});

test('livelli: il livello scende e toglie sezioni e righe', () => {
  const l3 = costruisciPrompt(C10, { livello: 3 });
  const l2 = costruisciPrompt(C10, { livello: 2 });
  const l1 = costruisciPrompt(C10, { livello: 1 });
  const l0 = costruisciPrompt(C10, { livello: 0 });
  assert.ok(l3.includes('Muesli Cameo High Protein 50 g'));
  assert.ok(!l2.includes('Muesli Cameo High Protein'));
  assert.ok(l2.includes('[mangiato] Colazione:'));
  assert.ok(l1.includes('== ULTIMI DATI =='));
  assert.ok(!l0.includes('== ULTIMI DATI =='));
  assert.ok(!l0.includes('== PROFILO =='));
  assert.ok(!l0.includes('[mangiato] Colazione:'));
  assert.ok(l0.includes('Totale mangiato: 2.475 kcal'));
  assert.ok(l0.includes('== DOMANDA =='));
});

test('senza misure non compare la sezione ULTIMI DATI', () => {
  const dati = { ...structuredClone(C10), misure: { peso: [], vita: [], passi: [], sonnoMin: [], massaGrassa: [], mediaPesoSettimana: null }, suggerimento: null };
  assert.ok(!costruisciPrompt(dati).includes('== ULTIMI DATI =='));
});

test('ULTIMI DATI: al livello 1 resta un solo valore per serie', () => {
  const dati = structuredClone(C10);
  dati.misure.peso = [{ data: '2026-11-27', valore: 70.9 }, ...dati.misure.peso];
  const l2 = costruisciPrompt(dati, { livello: 2 });
  const l1 = costruisciPrompt(dati, { livello: 1 });
  assert.ok(l2.includes('Peso: 27/11 70,9 kg · 28/11 70,4 kg'));
  assert.ok(l1.includes('Peso: 29/11 71 kg (media settimana 70,7 kg)'));
});

test('linkClaude: schema claude e https, testo decodificabile', () => {
  const t = costruisciPrompt(C10);
  const u = linkClaude(t);
  assert.ok(u.startsWith('claude://claude.ai/new?q='));
  assert.equal(decodeURIComponent(u.slice('claude://claude.ai/new?q='.length)), t);
  const h = linkClaude(t, { schema: 'https' });
  assert.ok(h.startsWith('https://claude.ai/new?q='));
  assert.equal(decodeURIComponent(h.slice('https://claude.ai/new?q='.length)), t);
});

test('promptAdattato: domanda molto lunga viene accorciata entro il limite', () => {
  const lunga = 'parola '.repeat(3000);
  const r = promptAdattato(conDomanda(lunga));
  assert.ok(r.url.length <= LIMITE_URL);
  assert.equal(r.troncato, true);
  assert.equal(r.livello, 0);
  assert.ok(r.url.startsWith('claude://claude.ai/new?q='));
});

test('promptAdattato: una domanda breve resta intera e al livello 3', () => {
  const r = promptAdattato(C10);
  assert.equal(r.troncato, false);
  assert.equal(r.livello, 3);
  assert.ok(r.url.length <= LIMITE_URL);
});

test('promptAdattato: un profilo con note lunghe fa scendere il livello', () => {
  const dati = structuredClone(C10);
  dati.profilo.note = 'a'.repeat(13000);
  const r = promptAdattato(dati);
  assert.equal(r.livello, 0);
  assert.equal(r.troncato, false);
  assert.ok(r.url.length <= LIMITE_URL);
});

test('promptAdattato: schema https usa il prefisso https', () => {
  const r = promptAdattato(C10, { schema: 'https' });
  assert.ok(r.url.startsWith('https://claude.ai/new?q='));
});
