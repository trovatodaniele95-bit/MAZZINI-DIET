import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import {
  giornoRegistrato, statisticheSettimanali, aderenzaRecente, stimaFabbisogno, sintesiMisure, KCAL_PER_KG,
} from '../../app/progressi/statistiche.js';
import { vistaGiorno } from '../../app/oggi/diario.js';

const cat = catalogoProva();
const OGGI = '2026-11-30'; // lunedì
const SLOT = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];

/** Giorno con tutti i pasti nello stato dato; `eccezioni` = {slot: stato | {stato, voci}}. */
function giorno(stato = 'mangiato', eccezioni = {}) {
  const pasti = {};
  for (const s of SLOT) pasti[s] = { stato };
  for (const [s, v] of Object.entries(eccezioni)) pasti[s] = typeof v === 'string' ? { stato: v } : v;
  return { pasti };
}

test('giornoRegistrato: serve un pasto mangiato o un extra', () => {
  assert.equal(giornoRegistrato(undefined), false);
  assert.equal(giornoRegistrato({ tipo: 'ON' }), false);
  assert.equal(giornoRegistrato({ pasti: { pranzo: { stato: 'saltato' } } }), false);
  assert.equal(giornoRegistrato({ pasti: { pranzo: { stato: 'mangiato' } } }), true);
  assert.equal(giornoRegistrato({ extra: [{ id: 'x', nome: 'x', voci: [] }] }), true);
});

test('statisticheSettimanali: medie, giorni completi, ON, aderenza', () => {
  const diario = {
    '2026-11-23': giorno('mangiato'), // lunedì della settimana precedente
    '2026-11-24': { ...giorno('mangiato'), tipo: 'ON' },
    '2026-11-25': giorno('mangiato', { cena: 'previsto' }), // registrato ma non completo
    '2026-11-26': giorno('previsto'), // non registrato
  };
  const st = statisticheSettimanali(cat, diario, { oggi: OGGI, settimane: 2 });
  assert.equal(st.length, 2);
  const w = st[0];
  assert.equal(w.inizio, '2026-11-23');
  assert.equal(w.giorniRegistrati, 3);
  assert.equal(w.giorniCompleti, 2);
  assert.equal(w.giorniON, 1);
  assert.deepEqual(w.pasti, { totale: 21, mangiato: 20, previsto: 1, saltato: 0, modificati: 0, aderenti: 20 });
  assert.equal(w.aderenza, Math.round((20 / 21) * 100));
  // la media è quella dei due giorni completi, calcolata dal codice
  const k = (d) => vistaGiorno(cat, diario, d).totali.mangiato.kcal;
  assert.equal(w.medie.kcal, Math.round((k('2026-11-23') + k('2026-11-24')) / 2));
  // settimana in corso senza registrazioni
  assert.equal(st[1].giorniRegistrati, 0);
  assert.equal(st[1].medie, null);
  assert.equal(st[1].aderenza, null);
});

test('statisticheSettimanali: un pasto con grammi modificati non è aderente', () => {
  const diario = { '2026-11-24': giorno('mangiato', { pranzo: { stato: 'mangiato', voci: [{ alimentoId: 'pasta-semola', grammi: 90 }] } }) };
  const [w] = statisticheSettimanali(cat, diario, { oggi: '2026-11-25', settimane: 1 });
  assert.equal(w.pasti.modificati, 1);
  assert.equal(w.pasti.aderenti, 6);
  assert.equal(w.aderenza, Math.round((6 / 7) * 100));
});

test('statisticheSettimanali: i giorni futuri non contano e il diario vuoto dà settimane vuote', () => {
  const diario = { '2026-12-02': giorno('mangiato') };
  const st = statisticheSettimanali(cat, diario, { oggi: OGGI, settimane: 3 });
  assert.equal(st.length, 3);
  assert.ok(st.every((w) => w.giorniRegistrati === 0));
  assert.deepEqual(statisticheSettimanali(cat, {}, { oggi: OGGI, settimane: 1 })[0].pasti, { totale: 0, mangiato: 0, previsto: 0, saltato: 0, modificati: 0, aderenti: 0 });
});

test('aderenzaRecente: serve un minimo di giorni registrati', () => {
  const diario = {};
  for (const d of ['2026-11-23', '2026-11-24', '2026-11-25']) diario[d] = giorno('mangiato');
  assert.equal(aderenzaRecente(statisticheSettimanali(cat, diario, { oggi: OGGI, settimane: 2 })), null); // 3 giorni < 4
  diario['2026-11-26'] = giorno('mangiato');
  assert.equal(aderenzaRecente(statisticheSettimanali(cat, diario, { oggi: OGGI, settimane: 2 })), 100);
  diario['2026-11-27'] = giorno('saltato');
  diario['2026-11-27'].pasti.colazione = { stato: 'mangiato' }; // registrato, 6 pasti saltati
  // 4 giorni 100% (28 pasti) + 1 giorno con 1 pasto aderente su 7 → 29/35
  assert.equal(aderenzaRecente(statisticheSettimanali(cat, diario, { oggi: OGGI, settimane: 2 })), Math.round((29 / 35) * 100));
});

test('stimaFabbisogno: kcal medie meno la variazione del peso medio per 7.700 kcal/kg', () => {
  const diario = {};
  for (const d of ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']) diario[d] = giorno('mangiato');
  const stat = statisticheSettimanali(cat, diario, { oggi: OGGI, settimane: 2 });
  const misure = { giorni: { '2026-11-16': { peso: 71 }, '2026-11-17': { peso: 71 }, '2026-11-23': { peso: 70.6 }, '2026-11-24': { peso: 70.6 } } };
  const s = stimaFabbisogno(stat, misure);
  assert.equal(s.settimana, '2026-11-23');
  assert.equal(s.deltaPeso, -0.4);
  assert.equal(s.stima, Math.round(stat[0].medie.kcal + (0.4 * KCAL_PER_KG) / 7));
  assert.equal(stimaFabbisogno(stat, { giorni: { '2026-11-23': { peso: 70 } } }), null); // manca la settimana prima
  assert.equal(stimaFabbisogno(statisticheSettimanali(cat, {}, { oggi: OGGI, settimane: 2 }), misure), null);
});

test('sintesiMisure: peso medio, variazione settimanale e vita nel periodo', () => {
  const misure = { giorni: {
    '2026-11-09': { peso: 70, vita: 81 }, '2026-11-10': { peso: 70.2 },
    '2026-11-16': { peso: 69.8 }, '2026-11-17': { peso: 69.8 },
    '2026-11-23': { peso: 69.4, vita: 79.6 }, '2026-11-24': { peso: 69.6 },
  } };
  const s = sintesiMisure(misure);
  assert.equal(s.pesoMedio, 69.5);
  assert.equal(s.variazioneSettimanale, -0.3);
  assert.equal(s.deltaVita, -1.4);
  assert.equal(sintesiMisure(misure, { da: '2026-11-20' }).deltaVita, null); // una sola vita nel periodo
  assert.deepEqual(sintesiMisure({ giorni: {} }), { pesoMedio: null, variazioneSettimanale: null, deltaVita: null });
});
