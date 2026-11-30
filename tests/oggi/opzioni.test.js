// Opzioni di vistaGiorno per data (W1, W2): aggiustamento e mantenimento valgono dalla data in cui sono stati applicati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aggiustamentoAl } from '../../app/oggi/opzioni.js';

const imp = (aggiustamentoKcal, storicoAggiustamenti) => ({ aggiustamentoKcal, storicoAggiustamenti });

test('aggiustamentoAl: senza storico vale il valore attuale', () => {
  assert.equal(aggiustamentoAl({ aggiustamentoKcal: 150 }, '2026-11-01'), 150);
  assert.equal(aggiustamentoAl({}, '2026-11-01'), 0);
  assert.equal(aggiustamentoAl(undefined, '2026-11-01'), 0);
});

test('aggiustamentoAl: i giorni prima di "Applica" non cambiano, dal giorno stesso in poi vale', () => {
  const i = imp(150, [{ data: '2026-11-30', codice: 'aumenta', deltaKcal: 150 }]);
  assert.equal(aggiustamentoAl(i, '2026-11-29'), 0);
  assert.equal(aggiustamentoAl(i, '2026-11-30'), 150);
  assert.equal(aggiustamentoAl(i, '2026-12-05'), 150);
});

test('aggiustamentoAl: più modifiche si sommano per data', () => {
  const i = imp(250, [{ data: '2026-11-10', deltaKcal: 150 }, { data: '2026-11-20', deltaKcal: 100 }]);
  assert.equal(aggiustamentoAl(i, '2026-11-05'), 0);
  assert.equal(aggiustamentoAl(i, '2026-11-15'), 150);
  assert.equal(aggiustamentoAl(i, '2026-11-25'), 250);
});

test('aggiustamentoAl: un azzeramento senza traccia non inventa un aggiustamento negativo nel passato', () => {
  const i = imp(0, [{ data: '2026-11-10', deltaKcal: 150 }]);
  assert.equal(aggiustamentoAl(i, '2026-11-05'), 0);
  assert.equal(aggiustamentoAl(i, '2026-11-30'), 0);
});
