import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { generaSpesa } from '../../app/spesa/genera.js';
import { pastiDaSettimana } from '../../app/spesa/selezione.js';
import { vistaGiorno } from '../../app/oggi/diario.js';

const cat = catalogoProva();
const A = attesi();
const DATA = '2026-11-30'; // lunedì

/** Grammi per alimento mangiati in Oggi (pranzo + cena) per quel giorno. */
function grammiOggi(opzioni, tipo) {
  const v = vistaGiorno(cat, { [DATA]: { tipo } }, DATA, opzioni);
  const m = new Map();
  for (const p of v.pasti.filter((x) => x.slot === 'pranzo' || x.slot === 'cena')) {
    for (const x of p.voci) if (!x.qb) m.set(x.alimentoId, (m.get(x.alimentoId) ?? 0) + x.grammi);
  }
  return { m, v };
}

function grammiSpesa(opzioni, tipo, v) {
  const lista = generaSpesa(cat, {
    pasti: v.pasti.filter((p) => p.ricettaId).map((p) => ({ giorno: 'lun', pasto: p.slot, ricettaId: p.ricettaId })),
    tipi: { lun: tipo }, persone: [{ id: 'd', nome: 'D', principale: true }], ...opzioni,
  });
  return new Map(lista.reparti.flatMap((r) => r.voci).filter((x) => !x.qb).map((x) => [x.alimentoId, x.grammiLordi]));
}

for (const tipo of ['OFF', 'ON']) {
  for (const [nome, ag, cenaON] of [['senza aggiustamento', 0, 'piano'], ['+200 kcal', 200, 'piano'], ['-150 kcal', -150, 'piano'], ['cena ON scalata', 0, 'scalata']]) {
    test(`Oggi e Spesa usano gli stessi grammi (${tipo}, ${nome})`, () => {
      const { m, v } = grammiOggi({ aggiustamentoKcal: ag, aggiustaPorzioni: true, cenaON }, tipo);
      const s = grammiSpesa({ aggiustamentoKcal: ag, cenaON }, tipo, v);
      for (const [id, g] of m) assert.ok(Math.abs((s.get(id) ?? 0) - g) <= 0.5, `${id}: Oggi ${g} / Spesa ${s.get(id)}`);
    });
  }
}

test('con aggiustamento le porzioni cambiano davvero (e C4/C5/C5b restano identici a 0)', () => {
  const { v } = grammiOggi({}, 'ON');
  const zero = grammiSpesa({}, 'ON', v);
  const piu = grammiSpesa({ aggiustamentoKcal: 300 }, 'ON', v);
  assert.notDeepEqual([...zero], [...piu]);
  for (const k of ['C4_spesa3giorni2persone', 'C5_pranzoSingolo3persone', 'C5b_pranzoSingolo3persone_conFissi']) {
    assert.deepStrictEqual(generaSpesa(cat, { ...A[k].input, aggiustamentoKcal: 0, cenaON: 'piano' }), A[k].atteso, k);
  }
});

test("l'aggiustamento riguarda solo la persona principale; le altre mangiano il piano per il loro fattore", () => {
  const { v } = grammiOggi({}, 'OFF');
  const pasti = v.pasti.filter((p) => p.ricettaId && p.slot !== 'colazione').map((p) => ({ giorno: 'lun', pasto: p.slot, ricettaId: p.ricettaId }));
  const base = { pasti, tipi: { lun: 'OFF' } };
  const principale = { id: 'd', nome: 'D', principale: true };
  const altra = { id: 'p', nome: 'P', principale: false, fattore: 1 };
  const solo0 = generaSpesa(cat, { ...base, persone: [principale] });
  const solo1 = generaSpesa(cat, { ...base, persone: [principale], aggiustamentoKcal: 300 });
  const due1 = generaSpesa(cat, { ...base, persone: [principale, altra], aggiustamentoKcal: 300 });
  const tot = (l, id) => l.reparti.flatMap((r) => r.voci).find((x) => x.alimentoId === id)?.grammiLordi ?? 0;
  const ids = solo0.reparti.flatMap((r) => r.voci).filter((x) => !x.qb).map((x) => x.alimentoId);
  for (const id of ids) assert.ok(Math.abs(tot(due1, id) - (tot(solo1, id) + tot(solo0, id))) <= 1, id);
});

test('F13a: pastiDaSettimana usa il piano della settimana, null se vuoto', () => {
  const date = ['2026-11-30', '2026-12-01'];
  assert.equal(pastiDaSettimana({ catalogo: cat, pianoSettimana: {}, date }), null);
  const piano = { '2026-11-30': { pranzo: 'prova-riso-pollo', cena: null, tipo: 'ON', pizza: false } };
  const r = pastiDaSettimana({ catalogo: cat, pianoSettimana: piano, date });
  assert.equal(r.tipi.lun, 'ON');
  assert.ok(r.pasti.some((p) => p.giorno === 'lun' && p.pasto === 'pranzo' && p.ricettaId === 'prova-riso-pollo'));
});
