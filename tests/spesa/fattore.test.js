import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { generaSpesa, fattorePersona, moltiplicatorePersone, ordinaReparti } from '../../app/spesa/genera.js';

const cat = catalogoProva();
const A = attesi();

test('F12: fattore 1 (o assente o non valido) non cambia i risultati di C4, C5, C5b', () => {
  for (const k of ['C4_spesa3giorni2persone', 'C5_pranzoSingolo3persone', 'C5b_pranzoSingolo3persone_conFissi']) {
    const c = A[k];
    const conFattore = { ...c.input, persone: c.input.persone.map((p, i) => ({ ...p, fattore: i % 2 ? 1 : undefined })) };
    assert.deepStrictEqual(generaSpesa(cat, conFattore), c.atteso, k);
    const strano = { ...c.input, persone: c.input.persone.map((p) => ({ ...p, fattore: 'x' })) };
    assert.deepStrictEqual(generaSpesa(cat, strano), c.atteso, k + ' (non valido)');
  }
});

test('F12: il fattore scala pranzi e cene (somma dei fattori)', () => {
  const base = A.C5_pranzoSingolo3persone.input;
  const p = (id, fattore, principale = false) => ({ id, nome: id, principale, fattore });
  const g = (l, id) => l.reparti.flatMap((r) => r.voci).find((v) => v.alimentoId === id);
  const solo = generaSpesa(cat, { ...base, persone: [p('a', 1)] });
  const mezzo = generaSpesa(cat, { ...base, persone: [p('a', 1), p('b', 0.5)] });
  const doppio = generaSpesa(cat, { ...base, persone: [p('a', 1), p('b', 1)] });
  assert.equal(moltiplicatorePersone([p('a', 1), p('b', 0.5)]), 1.5);
  const voce = solo.reparti.flatMap((r) => r.voci).find((v) => !v.qb && v.grammiLordi >= 30);
  const x1 = g(solo, voce.alimentoId).grammiLordi;
  const x15 = g(mezzo, voce.alimentoId).grammiLordi;
  const x2 = g(doppio, voce.alimentoId).grammiLordi;
  assert.ok(x15 > x1 && x15 < x2);
  assert.ok(Math.abs(x15 - (x1 + x2) / 2) <= 1);
  assert.equal(fattorePersona({ fattore: 9 }), 3);
  assert.equal(fattorePersona({ fattore: 0 }), 1);
  assert.equal(fattorePersona({}), 1);
});

test("F13c: ordinaReparti segue l'elenco e lascia in coda i non elencati", () => {
  const ids = cat.reparti.map((x) => x.id);
  const ordine = [ids[2], ids[0]];
  const ris = ordinaReparti(cat.reparti, ordine).map((x) => x.id);
  assert.deepEqual(ris.slice(0, 2), ordine);
  assert.deepEqual(ris.slice(2), ids.filter((i) => !ordine.includes(i)));
  assert.deepEqual(ordinaReparti(cat.reparti, null).map((x) => x.id), ids);
  const lista = generaSpesa(cat, { ...A.C4_spesa3giorni2persone.input, ordineReparti: [...ids].reverse() });
  const ordinati = lista.reparti.map((x) => x.id);
  assert.deepEqual(ordinati, [...ids].reverse().filter((i) => ordinati.includes(i)));
});
