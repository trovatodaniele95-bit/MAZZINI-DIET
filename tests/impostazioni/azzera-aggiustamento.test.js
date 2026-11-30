import test from 'node:test';
import assert from 'node:assert/strict';
import { campiAzzeraAggiustamento } from '../../app/impostazioni/schermata.js';
import { aggiustamentoAl } from '../../app/oggi/opzioni.js';

const attivo = { aggiustamentoKcal: 150, storicoAggiustamenti: [{ data: '2026-11-10', codice: 'sale', deltaKcal: 150 }] };

test('W1: azzeramento in D, i giorni prima restano invariati', () => {
  assert.equal(aggiustamentoAl(attivo, '2026-11-20'), 150);
  const dopo = { ...attivo, ...campiAzzeraAggiustamento(attivo, '2026-11-25') };
  assert.equal(dopo.aggiustamentoKcal, 0);
  assert.equal(aggiustamentoAl(dopo, '2026-11-24'), 150); // giorno precedente a D
  assert.equal(aggiustamentoAl(dopo, '2026-11-20'), 150);
  assert.equal(aggiustamentoAl(dopo, '2026-11-09'), 0);   // prima di "Applica"
  assert.equal(aggiustamentoAl(dopo, '2026-11-25'), 0);   // giorno D
  assert.equal(aggiustamentoAl(dopo, '2026-12-01'), 0);   // dopo
});

test('W1: azzerare un aggiustamento senza storico conserva il passato', () => {
  const vecchio = { aggiustamentoKcal: -100, storicoAggiustamenti: [] };
  const dopo = { ...vecchio, ...campiAzzeraAggiustamento(vecchio, '2026-11-25') };
  assert.equal(aggiustamentoAl(dopo, '2026-11-01'), -100);
  assert.equal(aggiustamentoAl(dopo, '2026-11-25'), 0);
});

test('W1: con aggiustamento già a zero non aggiunge voci', () => {
  assert.deepEqual(campiAzzeraAggiustamento({ aggiustamentoKcal: 0, storicoAggiustamenti: [] }, '2026-11-25').storicoAggiustamenti, []);
});
