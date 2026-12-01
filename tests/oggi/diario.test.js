import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { arrotondaNutrienti } from '../../app/nutrizione/calcolo.js';
import { vistaGiorno, conStatoPasto, conVociPasto, conScelta, conExtra } from '../../app/oggi/diario.js';

const cat = catalogoProva();
const A = attesi();

function riassunto(v) {
  return {
    giorno: v.giorno, tipo: v.tipo, pizza: v.pizza, scelte: v.scelte,
    pasti: v.pasti.map((p) => ({ slot: p.slot, stato: p.stato, modificato: p.modificato, totali: arrotondaNutrienti(p.totali) })),
    extra: v.extra.map((e) => ({ id: e.id, totali: arrotondaNutrienti(e.totali) })),
    totali: {
      mangiato: arrotondaNutrienti(v.totali.mangiato),
      proiezione: arrotondaNutrienti(v.totali.proiezione),
      piano: arrotondaNutrienti(v.totali.piano),
    },
    obiettivi: v.obiettivi, confronto: v.confronto, suggerisciFrutta: v.suggerisciFrutta,
  };
}

test('C11: vista del giorno con diario compilato e giorno vuoto', () => {
  for (const caso of A.C11_vistaGiorno) {
    const { diario, data, aggiustamentoKcal } = caso.input;
    const v = vistaGiorno(cat, diario, data, { aggiustamentoKcal });
    assert.deepStrictEqual(riassunto(v), caso.atteso, caso.id);
  }
});

test('C3: giorno ON con le scelte di C3 e diario vuoto sul giorno → totali del piano', () => {
  const att = A.C3_giornataON;
  const diario = { '2026-11-30': { tipo: 'ON', scelte: { pranzo: att.input.pranzoId, cena: att.input.cenaId, dolce: att.input.dolceId } } };
  const v = vistaGiorno(cat, diario, '2026-11-30');
  assert.deepStrictEqual(arrotondaNutrienti(v.totali.piano), att.totali);
  assert.deepStrictEqual(arrotondaNutrienti(v.totali.proiezione), att.totali);
  assert.deepStrictEqual(v.pasti.map((p) => p.slot), att.pasti.map((p) => p.slot));
  assert.deepStrictEqual(v.pasti.map((p) => arrotondaNutrienti(p.totali)), att.pasti.map((p) => p.totali));
  assert.deepStrictEqual(arrotondaNutrienti(v.totali.mangiato), { kcal: 0, proteine: 0, carboidrati: 0, grassi: 0, fibre: 0 });
});

test('C3c: giorno OFF con pizza e nessun dolce', () => {
  const att = A.C3c_giornataPizzaOFF;
  const diario = { '2026-12-01': { tipo: 'OFF', pizza: true, scelte: { dolce: null } } };
  const v = vistaGiorno(cat, diario, '2026-12-01');
  assert.deepStrictEqual(arrotondaNutrienti(v.totali.piano), att.totali);
  assert.ok(!v.pasti.some((p) => p.slot === 'dolce'));
});

test('le funzioni con… non mutano l\'input', () => {
  const d0 = { '2026-11-30': { tipo: 'ON', scelte: { pranzo: 'prova-pasta-pollo' }, pasti: { pranzo: { stato: 'mangiato', voci: [{ alimentoId: 'pasta-semola', grammi: 100, ruolo: 'A' }] } } } };
  const copia = structuredClone(d0);
  const voci = [{ alimentoId: 'pasta-semola', grammi: 90, ruolo: 'A' }];
  const risultati = [
    conStatoPasto(d0, '2026-11-30', 'cena', 'saltato'),
    conVociPasto(d0, '2026-11-30', 'cena', voci, 'costruttore'),
    conScelta(d0, '2026-11-30', { pranzo: 'prova-riso-pollo', pizza: true }),
    conExtra(d0, '2026-11-30', [{ id: 'x1', nome: 'Frutta', voci: [{ alimentoId: 'banana', grammi: 90 }] }]),
  ];
  assert.deepStrictEqual(d0, copia);
  assert.deepStrictEqual(voci, [{ alimentoId: 'pasta-semola', grammi: 90, ruolo: 'A' }]);
  for (const r of risultati) assert.notStrictEqual(r, d0);
});

test('conStatoPasto e conVociPasto scrivono nel giorno giusto', () => {
  let d = conStatoPasto({}, '2026-11-30', 'pranzo', 'mangiato');
  assert.equal(d['2026-11-30'].pasti.pranzo.stato, 'mangiato');
  d = conVociPasto(d, '2026-11-30', 'pranzo', [{ alimentoId: 'pasta-semola', grammi: 90 }], 'manuale');
  assert.deepStrictEqual(d['2026-11-30'].pasti.pranzo, {
    stato: 'mangiato', voci: [{ alimentoId: 'pasta-semola', grammi: 90, ruolo: 'extra' }], origine: 'manuale',
  });
  d = conVociPasto(d, '2026-11-30', 'pranzo', null);
  assert.deepStrictEqual(d['2026-11-30'].pasti.pranzo, { stato: 'mangiato' });
});

test('conScelta cancella le voci modificate degli slot interessati e conserva lo stato', () => {
  const base = {
    '2026-11-30': {
      tipo: 'OFF',
      pasti: {
        pranzo: { stato: 'mangiato', voci: [{ alimentoId: 'pasta-semola', grammi: 100, ruolo: 'A' }], origine: 'manuale' },
        cena: { voci: [{ alimentoId: 'salmone', grammi: 100, ruolo: 'B' }], origine: 'manuale' },
      },
    },
  };
  const cambioPranzo = conScelta(base, '2026-11-30', { pranzo: 'prova-riso-pollo' });
  assert.deepStrictEqual(cambioPranzo['2026-11-30'].pasti.pranzo, { stato: 'mangiato' });
  assert.ok(cambioPranzo['2026-11-30'].pasti.cena.voci);
  assert.equal(cambioPranzo['2026-11-30'].scelte.pranzo, 'prova-riso-pollo');

  const cambioTipo = conScelta(base, '2026-11-30', { tipo: 'ON' });
  assert.equal(cambioTipo['2026-11-30'].tipo, 'ON');
  assert.ok(!cambioTipo['2026-11-30'].pasti?.cena);

  const stessoTipo = conScelta(base, '2026-11-30', { tipo: 'OFF' });
  assert.ok(stessoTipo['2026-11-30'].pasti.cena.voci);

  const pizza = conScelta(base, '2026-11-30', { pizza: true });
  assert.equal(pizza['2026-11-30'].pizza, true);
  assert.ok(!pizza['2026-11-30'].pasti.cena);
});

test('conExtra: gli extra contano come mangiati nella vista', () => {
  const d = conExtra({}, '2026-11-30', [{ id: 'x1', nome: 'Spuntino', voci: [{ alimentoId: 'banana', grammi: 120 }] }]);
  const v = vistaGiorno(cat, d, '2026-11-30');
  assert.equal(arrotondaNutrienti(v.totali.mangiato).kcal, 79);
  assert.equal(v.extra[0].nome, 'Spuntino');
});

test('piatto composto: il pasto non porta più il nome della ricetta del piano e ha il segno composto', async () => {
  const { catalogoReale } = await import('../integrazione/aiuti.js');
  const cat = catalogoReale();
  const voci = [{ alimentoId: 'pasta-semola', grammi: 90 }, { alimentoId: 'tonno-naturale', grammi: 80 }, { alimentoId: 'ceci-scatola', grammi: 30 }];
  const comp = vistaGiorno(cat, conVociPasto({}, '2026-11-30', 'pranzo', voci, 'costruttore'), '2026-11-30').pasti.find((p) => p.slot === 'pranzo');
  assert.equal(comp.composto, true);
  assert.match(comp.nome, /^Piatto composto: pasta/i);
  assert.ok(comp.nome.toLowerCase().includes('tonno'));
  const man = vistaGiorno(cat, conVociPasto({}, '2026-11-30', 'pranzo', voci, 'manuale'), '2026-11-30').pasti.find((p) => p.slot === 'pranzo');
  assert.equal(man.composto, false);
  assert.ok(!/^Piatto composto/.test(man.nome), 'grammi modificati a mano: resta la ricetta');
});
