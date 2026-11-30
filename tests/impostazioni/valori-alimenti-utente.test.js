// W21: gli alimenti utente che arrivano da un backup (dati non fidati) vanno controllati nei valori.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unisciAlimentiUtente } from '../../app/nucleo/alimenti-utente.js';
import { validaSezione } from '../../app/nucleo/migrazioni.js';

const OK = { kcal: 100, proteine: 5, carboidrati: 10, grassi: 2, fibre: 1 };

test('W21: valori negativi, non numerici o fuori scala scartano l\'alimento', () => {
  assert.deepEqual(unisciAlimentiUtente([], [{ id: 'u-x', per100: { ...OK, kcal: -5 } }]), []);
  assert.deepEqual(unisciAlimentiUtente([], [{ id: 'u-x', per100: { ...OK, proteine: '10' } }]), []);
  assert.deepEqual(unisciAlimentiUtente([], [{ id: 'u-x', per100: { ...OK, kcal: 5000 } }]), []);
  assert.deepEqual(unisciAlimentiUtente([], [{ id: 'u-x', per100: { ...OK, grassi: 120 } }]), []);
});

test('W21: unita e confezione restano solo con grammi > 0', () => {
  const out = unisciAlimentiUtente([], [{ id: 'u-y', per100: OK, unita: { grammi: 0, nome: 'x' }, confezione: { grammi: -3, nome: 'y' } }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].unita, null);
  assert.equal(out[0].confezione, null);
  assert.equal(unisciAlimentiUtente([], [{ id: 'u-z', per100: OK, unita: { grammi: 50, nome: 'un pezzo' } }])[0].unita.grammi, 50);
});

test('W21: la validazione del backup scarta le voci non valide e le conta', () => {
  const r = validaSezione('alimentiUtente', [{ id: 'u-a', per100: OK }, { id: 'u-b', per100: { ...OK, kcal: -1 } }, 'x']);
  assert.equal(r.ok, true);
  assert.equal(r.valore.length, 1);
  assert.equal(r.ripuliti, 2);
  assert.equal(validaSezione('alimentiUtente', {}).ok, false);
});
