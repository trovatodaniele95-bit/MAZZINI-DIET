import test from 'node:test';
import assert from 'node:assert/strict';
import { scalaAsse } from '../../app/progressi/grafico.js';

test('scalaAsse: tacche tonde che contengono i dati', () => {
  assert.deepStrictEqual(scalaAsse(69.4, 70.1, 4), { min: 69, max: 70.5, passo: 0.5, tacche: [69, 69.5, 70, 70.5] });
  assert.deepStrictEqual(scalaAsse(0, 12000, 4), { min: 0, max: 15000, passo: 5000, tacche: [0, 5000, 10000, 15000] });
  assert.deepStrictEqual(scalaAsse(0, 10, 4), { min: 0, max: 10, passo: 5, tacche: [0, 5, 10] });
  assert.deepStrictEqual(scalaAsse(68.6, 70.1, 5), { min: 68.5, max: 70.5, passo: 0.5, tacche: [68.5, 69, 69.5, 70, 70.5] });
});

test('scalaAsse: serie costante e argomenti invertiti', () => {
  assert.deepStrictEqual(scalaAsse(70, 70, 4), { min: 68, max: 72, passo: 2, tacche: [68, 70, 72] });
  assert.deepStrictEqual(scalaAsse(70.1, 69.4, 4), scalaAsse(69.4, 70.1, 4));
});

test('scalaAsse: sempre 3–5 tacche, estremi che contengono i dati, tacche crescenti', () => {
  for (const [min, max] of [[0, 1], [6.5, 8.5], [21, 22.4], [1500, 2600], [-3, 4], [0.001, 0.004], [60, 61000]]) {
    for (const n of [3, 4, 5]) {
      const s = scalaAsse(min, max, n);
      assert.ok(s.tacche.length >= 3 && s.tacche.length <= 5, `${min}-${max}/${n}: ${s.tacche}`);
      assert.ok(s.min <= min && s.max >= max);
      assert.equal(s.tacche[0], s.min);
      assert.equal(s.tacche.at(-1), s.max);
      s.tacche.forEach((t, i) => i && assert.ok(t > s.tacche[i - 1]));
    }
  }
});
