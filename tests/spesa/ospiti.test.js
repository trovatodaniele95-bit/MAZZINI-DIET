// Ospiti per pasto nella Spesa: calcolo delle quantità, indicazione "di cui per ospiti", aiuti sull'elenco dei pasti.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { generaSpesa, PERSONE_PREDEFINITE } from '../../app/spesa/genera.js';
import { ospitiDi, testoOspiti, totaleOspiti, ospitiMassimi, impostaOspiti, conservaOspiti, limitaOspiti, MAX_OSPITI } from '../../app/spesa/ospiti.js';
import { testoWhatsApp } from '../../app/spesa/testo.js';

const cat = catalogoProva();
const A = attesi();
const principale = PERSONE_PREDEFINITE[0];
const base = A.C5_pranzoSingolo3persone.input;
const voci = (l) => Object.fromEntries(l.reparti.flatMap((r) => r.voci).map((v) => [v.alimentoId, v]));
const conOspiti = (n, extra = {}) => generaSpesa(cat, {
  ...base, persone: [principale], includiFissi: false, includiDolce: false, ...extra, pasti: base.pasti.map((p) => ({ ...p, ...(n ? { ospiti: n } : {}) })),
});

test('ospiti: 0 ospiti = stessa lista di prima, nessun campo in più', () => {
  const solo = generaSpesa(cat, { ...base, persone: [principale], includiFissi: false, includiDolce: false });
  assert.deepStrictEqual(conOspiti(0), solo);
  assert.ok(Object.values(voci(solo)).every((v) => !('grammiOspiti' in v)));
});

test('ospiti: ogni ospite aggiunge una porzione uguale alla tua su tutti gli ingredienti (1 e 3 ospiti)', () => {
  const solo = voci(conOspiti(0));
  const uno = voci(conOspiti(1));
  const tre = voci(conOspiti(3));
  const prova = Object.values(solo).filter((v) => !v.qb && v.grammiLordi >= 30);
  assert.ok(prova.length > 0);
  for (const v of prova) {
    const x = v.grammiLordi;
    assert.ok(Math.abs(uno[v.alimentoId].grammiLordi - 2 * x) <= 1, `${v.alimentoId} 1 ospite`);
    assert.ok(Math.abs(tre[v.alimentoId].grammiLordi - 4 * x) <= 2, `${v.alimentoId} 3 ospiti`);
    // "di cui per ospiti" è la parte degli ospiti: la tua resta quella di prima
    assert.ok(Math.abs(uno[v.alimentoId].grammiOspiti - x) <= 1);
    assert.ok(Math.abs(tre[v.alimentoId].grammiOspiti - 3 * x) <= 2);
    assert.ok(Math.abs(tre[v.alimentoId].grammiLordi - tre[v.alimentoId].grammiOspiti - x) <= 1);
  }
  for (const v of Object.values(solo).filter((x) => x.qb)) assert.equal(uno[v.alimentoId].qb, true); // q.b. resta q.b.
});

test('ospiti: più pasti, ognuno col suo numero; i pasti fissi e il dolce restano solo tuoi', () => {
  const pasti = [
    { giorno: 'lun', pasto: 'pranzo', ricettaId: cat.menu.giorni[0].pranzo[0], ospiti: 2 },
    { giorno: 'lun', pasto: 'cena', ricettaId: cat.menu.giorni[0].cena[0] },
    { giorno: 'mar', pasto: 'pranzo', ricettaId: cat.menu.giorni[1].pranzo[0], ospiti: 1 },
  ];
  const r = { pasti, tipi: { lun: 'OFF', mar: 'OFF' }, persone: [principale], includiFissi: true, includiDolce: false, dolceId: null, dispensa: [] };
  const insieme = generaSpesa(cat, r);
  const somma = {};
  // Stessa lista costruita pasto per pasto con il numero di persone equivalente (principale + ospiti), poi tolti i fissi contati una volta per giorno.
  for (const [i, p] of pasti.entries()) {
    const parziale = generaSpesa(cat, { ...r, includiFissi: false, pasti: [{ ...p, ospiti: undefined }], persone: Array.from({ length: 1 + ospitiDi(p) }, (_, k) => ({ id: 'p' + k, nome: 'p', principale: k === 0 })) });
    for (const v of parziale.reparti.flatMap((x) => x.voci)) if (!v.qb) somma[v.alimentoId] = (somma[v.alimentoId] ?? 0) + v.grammiLordi;
    void i;
  }
  const senzaFissi = voci(generaSpesa(cat, { ...r, includiFissi: false }));
  for (const [id, g] of Object.entries(somma)) assert.ok(Math.abs(senzaFissi[id].grammiLordi - g) <= pasti.length, `${id}: ${senzaFissi[id].grammiLordi} contro ${g}`);
  // con i fissi in più la lista non perde nulla e gli ospiti non moltiplicano i fissi
  const conFissi = voci(insieme);
  for (const [id, v] of Object.entries(senzaFissi)) assert.ok(conFissi[id].grammiLordi >= v.grammiLordi - 1);
  assert.equal(totaleOspiti(pasti), 3);
  assert.equal(ospitiMassimi(pasti), 2);
});

test('ospiti: gli ospiti mangiano il piano anche con un aggiustamento calorico; le tue quantità cambiano come prima', () => {
  const senza = voci(conOspiti(0, { aggiustamentoKcal: 300 }));
  const con = voci(conOspiti(2, { aggiustamentoKcal: 300 }));
  const zero = voci(conOspiti(0));
  for (const [id, v] of Object.entries(con)) {
    if (v.qb) continue;
    assert.ok(Math.abs(v.grammiLordi - v.grammiOspiti - senza[id].grammiLordi) <= 1, `${id}: la tua parte non deve cambiare`);
    assert.ok(Math.abs(v.grammiOspiti - 2 * zero[id].grammiLordi) <= 2, `${id}: gli ospiti mangiano il piano`);
  }
});

test('ospiti: la dispensa si toglie dal totale, "di cui per ospiti" resta la parte lorda', () => {
  const lista = conOspiti(2);
  const v = Object.values(voci(lista)).find((x) => !x.qb && x.grammiLordi >= 50);
  const l2 = voci(conOspiti(2, { dispensa: [{ alimentoId: v.alimentoId, grammi: 20 }] }))[v.alimentoId];
  assert.equal(l2.grammiOspiti, v.grammiOspiti);
  assert.ok(Math.abs(l2.grammi - (v.grammiLordi - 20)) <= 1);
});

test('ospiti: valori non validi o oltre il limite vengono corretti', () => {
  assert.equal(limitaOspiti(-3), 0);
  assert.equal(limitaOspiti('x'), 0);
  assert.equal(limitaOspiti(2.9), 2);
  assert.equal(limitaOspiti(99), MAX_OSPITI);
  assert.equal(MAX_OSPITI, 12);
  assert.deepStrictEqual(voci(conOspiti(99)), voci(conOspiti(12)));
  assert.equal(testoOspiti(1), '1 ospite');
  assert.equal(testoOspiti(2), '2 ospiti');
});

test('ospiti: impostaOspiti e conservaOspiti non mutano e tolgono il campo a 0', () => {
  const pasti = [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'a' }, { giorno: 'lun', pasto: 'cena', ricettaId: 'b', ospiti: 2 }, { giorno: 'mar', pasto: 'cena', ricettaId: 'c' }];
  const copia = structuredClone(pasti);
  const nuovi = impostaOspiti(pasti, [{ giorno: 'lun', pasto: 'pranzo' }, { giorno: 'lun', pasto: 'cena' }], 3);
  assert.deepEqual(pasti, copia);
  assert.deepEqual(nuovi.map(ospitiDi), [3, 3, 0]);
  const zero = impostaOspiti(nuovi, [{ giorno: 'lun', pasto: 'cena' }], 0);
  assert.ok(!('ospiti' in zero[1]));
  const sostituiti = [{ giorno: 'lun', pasto: 'cena', ricettaId: 'x' }, { giorno: 'mer', pasto: 'cena', ricettaId: 'y' }];
  assert.deepEqual(conservaOspiti(sostituiti, pasti).map(ospitiDi), [2, 0]);
});

test('ospiti: nel testo da condividere compare la parte per gli ospiti', () => {
  const t = testoWhatsApp(conOspiti(2), { titolo: 'prova', alimenti: cat.alimenti });
  assert.match(t, /\(di cui per ospiti \d+ ?g\)/);
  assert.doesNotMatch(testoWhatsApp(conOspiti(0), { titolo: 'prova', alimenti: cat.alimenti }), /ospiti/);
});
