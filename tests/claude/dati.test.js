import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { costruisciDatiPrompt } from '../../app/claude/dati.js';
import { suggerisciAggiustamento } from '../../app/salute/aggiustamento.js';

const cat = catalogoProva();
const OGGI = '2026-11-30'; // lunedì

test('suggerisciAggiustamento: senza dati sono insufficienti', () => {
  assert.equal(suggerisciAggiustamento({ giorni: {} }, { oggi: OGGI }).codice, 'dati-insufficienti');
});

test('suggerisciAggiustamento: calo lento del peso e della vita = perfetto', () => {
  const giorni = {
    '2026-11-09': { peso: 70.0, vita: 80.5 }, '2026-11-10': { peso: 70.0 },
    '2026-11-16': { peso: 69.8 }, '2026-11-17': { peso: 69.8 },
    '2026-11-23': { peso: 69.5, vita: 79.5 }, '2026-11-24': { peso: 69.5 },
  };
  const s = suggerisciAggiustamento({ giorni }, { oggi: OGGI });
  assert.equal(s.codice, 'perfetto');
  assert.equal(s.deltaKcal, 0);
  assert.equal(s.deltaVita, -1);
});

test('suggerisciAggiustamento: peso stabile e vita ferma = riduci (-150 kcal)', () => {
  const giorni = {
    '2026-11-09': { peso: 70.0, vita: 80 }, '2026-11-10': { peso: 70.0 },
    '2026-11-16': { peso: 70.0 }, '2026-11-17': { peso: 70.0 },
    '2026-11-23': { peso: 70.0, vita: 80.2 }, '2026-11-24': { peso: 70.0 },
  };
  const s = suggerisciAggiustamento({ giorni }, { oggi: OGGI });
  assert.equal(s.codice, 'riduci');
  assert.equal(s.deltaKcal, -150);
});

test('costruisciDatiPrompt: pasti, totali, misure e profilo compilato', () => {
  const misure = {
    '2026-11-28': { peso: 70.4, passi: 5200 },
    '2026-11-29': { peso: 71, passi: 6300, sonnoMin: 435 },
  };
  const dati = costruisciDatiPrompt({
    catalogo: cat, oggi: OGGI, diario: {}, misure,
    profilo: { nome: 'Daniele', altezzaCm: null, annoNascita: null, note: '' },
    impostazioni: { aggiustamentoKcal: 0 }, domanda: 'Ciao?',
  });
  assert.equal(dati.data, OGGI);
  assert.equal(dati.tipo, 'OFF');
  assert.equal(dati.pasti.length, 7);
  assert.equal(dati.pasti[0].stato, 'previsto');
  assert.deepEqual(dati.profilo, { nome: 'Daniele' });
  assert.deepEqual(dati.misure.peso, [{ data: '2026-11-28', valore: 70.4 }, { data: '2026-11-29', valore: 71 }]);
  assert.deepEqual(dati.misure.sonnoMin, [{ data: '2026-11-29', valore: 435 }]);
  assert.equal(dati.misure.mediaPesoSettimana, null); // nessuna pesata nella settimana in corso (lun 30 nov)
  assert.equal(dati.domanda, 'Ciao?');
  assert.ok(dati.obiettivi.kcal);
});
