import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { arrotonda, arrotondaNutrienti, calcolaVoci, sommaNutrienti, nutrientiVoce, zeroNutrienti } from '../../app/nutrizione/calcolo.js';
import { vociPasto, vociFisso, vociDolce, fattoreON } from '../../app/nutrizione/pasti.js';
import { componiGiorno, sceltePredefinite, SLOT } from '../../app/nutrizione/giornata.js';
import { obiettiviDelGiorno, confrontaObiettivi } from '../../app/nutrizione/obiettivi.js';

const cat = catalogoProva();
const A = attesi();

test('arrotonda normalizza -0 e rispetta i decimali', () => {
  assert.ok(!Object.is(arrotonda(-0.2), -0));
  assert.equal(arrotonda(49.84, 1), 49.8);
  assert.equal(arrotonda(2475.4), 2475);
});

test('nutrientiVoce: qb vale zero, alimento sconosciuto lancia', () => {
  assert.deepEqual(nutrientiVoce(cat.alimenti, { alimentoId: 'aglio', grammi: 0, qb: true }), zeroNutrienti());
  assert.throws(() => nutrientiVoce(cat.alimenti, { alimentoId: 'xxx', grammi: 10 }), /Alimento sconosciuto: xxx/);
});

test('C1: macro di una ricetta OFF', () => {
  const att = A.C1_ricettaOFF;
  const voci = calcolaVoci(cat.alimenti, vociPasto(cat, att.input.ricettaId, att.input));
  const tot = sommaNutrienti(voci.map((v) => v.nutrienti));
  assert.deepStrictEqual(arrotondaNutrienti(tot), att.totali);
  assert.deepStrictEqual(
    voci.map((v) => ({ alimentoId: v.alimentoId, nutrienti: arrotondaNutrienti(v.nutrienti) })),
    att.perVoce,
  );
});

test('C2: scalatura ON', () => {
  for (const att of A.C2_scalaturaON) {
    const voci = vociPasto(cat, att.input.ricettaId, att.input);
    assert.deepStrictEqual(
      voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo, aggiuntaON: v.aggiuntaON })),
      att.voci,
    );
    const tot = sommaNutrienti(calcolaVoci(cat.alimenti, voci).map((v) => v.nutrienti));
    assert.deepStrictEqual(arrotondaNutrienti(tot), att.totali);
  }
});

test('fattoreON, vociFisso e vociDolce', () => {
  assert.equal(fattoreON(cat.piano, 'pasta-semola'), 115 / 85);
  assert.equal(fattoreON(cat.piano, 'zucchine'), 1);
  assert.equal(vociFisso(cat, 'shakeClassico', 'OFF').some((v) => v.aggiuntaON), false);
  assert.equal(vociFisso(cat, 'shakeClassico', 'ON').at(-1).alimentoId, 'banana');
  assert.throws(() => vociDolce(cat, 'non-esiste'));
  assert.throws(() => vociPasto(cat, 'non-esiste', { tipo: 'OFF', pasto: 'pranzo' }));
});

function confrontaGiorno(att) {
  const g = componiGiorno(cat, att.input);
  assert.deepStrictEqual(
    g.pasti.map((p) => ({
      slot: p.slot,
      ...(p.ricettaId ? { ricettaId: p.ricettaId } : {}),
      voci: p.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo, aggiuntaON: v.aggiuntaON })),
      totali: arrotondaNutrienti(p.totali),
    })),
    att.pasti,
  );
  assert.deepStrictEqual(arrotondaNutrienti(g.totali), att.totali);
  return g;
}

test('C3: giornata ON', () => {
  const att = A.C3_giornataON;
  const g = confrontaGiorno(att);
  assert.deepStrictEqual(g.pasti.map((p) => p.slot), SLOT);
  const ob = obiettiviDelGiorno(cat.piano, 'ON');
  assert.deepStrictEqual(ob, att.obiettivi);
  assert.deepStrictEqual(confrontaObiettivi(g.totali, ob), att.confronto);
});

test('C3b: aggiustamento +150', () => {
  const att = A.C3b_giornataON_aggiustamento150;
  const g = componiGiorno(cat, { giorno: 'lun', tipo: 'ON', pranzoId: 'prova-pasta-pollo', cenaId: 'prova-salmone-patate', dolceId: 'crema-proteica' });
  const piano0 = JSON.stringify(cat.piano);
  const ob = obiettiviDelGiorno(cat.piano, 'ON', 150);
  assert.equal(JSON.stringify(cat.piano), piano0, 'il piano non va modificato');
  assert.deepStrictEqual(ob, att.obiettivi);
  assert.deepStrictEqual(confrontaObiettivi(g.totali, ob), att.confronto);
});

test('C3c: giornata OFF con pizza e nessun dolce', () => {
  const att = A.C3c_giornataPizzaOFF;
  const g = confrontaGiorno(att);
  assert.equal(g.pizza, true);
  assert.ok(!g.pasti.some((p) => p.slot === 'dolce'));
  assert.deepStrictEqual(confrontaObiettivi(g.totali, obiettiviDelGiorno(cat.piano, 'OFF')), att.confronto);
});

test('sceltePredefinite', () => {
  assert.deepStrictEqual(sceltePredefinite(cat, 'lun'), { pranzo: 'prova-pasta-pollo', cena: 'prova-salmone-patate', dolce: 'crema-proteica' });
  assert.throws(() => sceltePredefinite(cat, 'xyz'));
});
