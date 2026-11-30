// Tappa 8 — suggerimento di aggiustamento: coerenza tra Progressi (app/salute) e "Chiedi a Claude" (app/claude).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { catalogoReale, leggiJSON, leggiTesto } from './aiuti.js';
import { suggerisciAggiustamento, TESTI_AGGIUSTAMENTO } from '../../app/salute/aggiustamento.js';
import { costruisciDatiPrompt } from '../../app/claude/dati.js';

const cat = catalogoReale();
const C8 = leggiJSON('tests/fixtures/attesi.json').casi.C8_aggiustamento;
const OGGI = '2026-11-30';

/** Scenari di soglia: medie W1/W3 che danno d = ±0,1 e −0,5 esatti (in aritmetica binaria non lo sono). */
function scenarioSoglia(m1, m3) {
  const m2 = (m1 + m3) / 2;
  return {
    giorni: {
      '2026-11-09': { peso: m1, vita: 80 }, '2026-11-10': { peso: m1 },
      '2026-11-16': { peso: m2 }, '2026-11-17': { peso: m2 },
      '2026-11-23': { peso: m3, vita: 80.2 }, '2026-11-24': { peso: m3 },
    },
  };
}
const SOGLIE = [[70.3, 70.1], [70.2, 70.0], [71.1, 70.1], [70.1, 70.3]];

const promptCodice = (misure, opz = {}) => costruisciDatiPrompt({
  catalogo: cat, oggi: opz.oggi ?? OGGI, diario: {}, misure: misure.giorni, profilo: { nome: '' },
  impostazioni: { dataInizioPiano: opz.dataInizioPiano ?? null }, domanda: '',
}).suggerimento;

test('salute/aggiustamento: i casi di soglia esatta seguono SPEC §5.8 (−0,1 è "stabile", +0,1 è "stabile", −0,5 è "lento")', () => {
  const attesi = ['riduci', 'riduci', 'continua', 'riduci'];
  SOGLIE.forEach(([m1, m3], i) => assert.equal(suggerisciAggiustamento(scenarioSoglia(m1, m3), { oggi: OGGI }).codice, attesi[i], `${m1}→${m3}`));
});

test('V3: il suggerimento nel prompt di Claude coincide con quello di Progressi (10 scenari C8 + 4 di soglia)', { todo: 'V3' }, () => {
  for (const c of C8) {
    const atteso = suggerisciAggiustamento(c.input.misure, { oggi: c.input.oggi, dataInizioPiano: c.input.dataInizioPiano ?? null });
    const s = promptCodice(c.input.misure, { oggi: c.input.oggi, dataInizioPiano: c.input.dataInizioPiano });
    assert.equal(s.codice, atteso.codice, c.id);
    assert.equal(s.titolo, TESTI_AGGIUSTAMENTO[atteso.codice].titolo, c.id);
  }
  for (const [m1, m3] of SOGLIE) {
    const m = scenarioSoglia(m1, m3);
    assert.equal(promptCodice(m).codice, suggerisciAggiustamento(m, { oggi: OGGI }).codice, `${m1}→${m3}`);
  }
});

test('V3: non esiste più la copia locale app/claude/aggiustamento.js e claude/dati.js usa app/salute/aggiustamento.js', { todo: 'V3' }, () => {
  assert.equal(existsSync(new URL('../../app/claude/aggiustamento.js', import.meta.url)), false);
  assert.match(leggiTesto('app/claude/dati.js'), /from '\.\.\/salute\/aggiustamento\.js'/);
});

test('V4: forzaSettimana(misure, oggi) restituisce l\'ultima forza inserita dal lunedì della settimana di oggi fino a oggi', { todo: 'V4' }, async () => {
  const { forzaSettimana } = await import('../../app/salute/aggiustamento.js');
  assert.equal(typeof forzaSettimana, 'function');
  const misure = { giorni: { '2026-11-27': { forza: 'su' }, '2026-11-30': { forza: 'giu' }, '2026-12-01': { peso: 70 } } };
  assert.equal(forzaSettimana(misure, '2026-12-02'), 'giu'); // inserita lunedì 30/11, oggi mercoledì 2/12
  assert.equal(forzaSettimana(misure, '2026-11-29'), 'su'); // domenica: settimana 23–29/11
  assert.equal(forzaSettimana({ giorni: { '2026-11-27': { forza: 'su' } } }, '2026-12-02'), null);
  assert.equal(forzaSettimana({ giorni: { '2026-12-03': { forza: 'giu' } } }, '2026-12-02'), null); // il futuro non conta
});

test('V4: la forza "giù" inserita lunedì vale anche mercoledì, sia per Progressi sia per il prompt di Claude', { todo: 'V4' }, async () => {
  const { forzaSettimana } = await import('../../app/salute/aggiustamento.js');
  const perfetto = C8.find((c) => c.id === 'perfetto').input.misure;
  const misure = { giorni: { ...perfetto.giorni, '2026-11-30': { forza: 'giu' } } };
  const oggi = '2026-12-02';
  const s = suggerisciAggiustamento(misure, { oggi, forza: forzaSettimana(misure, oggi) });
  assert.equal(s.codice, 'aumenta');
  assert.equal(promptCodice(misure, { oggi }).codice, 'aumenta');
  // Progressi deve passare forzaSettimana (non solo la forza del giorno corrente)
  assert.match(leggiTesto('app/progressi/schermata.js'), /forzaSettimana\(/);
});
