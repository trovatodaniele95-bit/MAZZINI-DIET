import test from 'node:test';
import assert from 'node:assert/strict';
import { attesi, leggiFixture, testoFixture } from '../aiuti/fixture.js';
import { importaSalute, unisciMisure, decodificaFrammento } from '../../app/salute/importa.js';
import { medieSettimanali, serie } from '../../app/salute/medie.js';
import { suggerisciAggiustamento, TESTI_AGGIUSTAMENTO } from '../../app/salute/aggiustamento.js';
import { settimanaISO } from '../../app/nucleo/date.js';
import { arrotonda } from '../../app/nutrizione/calcolo.js';

const A = attesi();
const testo = testoFixture('salute-prova.json');

test('C7: import dal testo di salute-prova.json', () => {
  const r = importaSalute(testo, { fontiAttivita: A.C7_importaSalute.input.fontiAttivita });
  assert.deepStrictEqual(r, A.C7_importaSalute.atteso);
  assert.deepStrictEqual(Object.keys(r.giorni), ['2026-11-27', '2026-11-28', '2026-11-29']);
});

test('C7: fonti predefinite uguali a quelle del caso', () => {
  assert.deepStrictEqual(importaSalute(testo), A.C7_importaSalute.atteso);
});

test('C7b: unisciMisure con le misure esistenti, senza modificare gli input', () => {
  const esistenti = leggiFixture('misure-esistenti-prova.json');
  const copiaEs = structuredClone(esistenti);
  const importate = importaSalute(testo);
  const copiaImp = structuredClone(importate);
  const r = unisciMisure(esistenti, importate);
  assert.deepStrictEqual(r, A.C7b_unisciMisure.atteso);
  assert.deepStrictEqual(esistenti, copiaEs);
  assert.deepStrictEqual(importate, copiaImp);
  assert.deepStrictEqual(unisciMisure(r, importate), r); // idempotente
});

test('unisciMisure: un peso meno recente non sostituisce quello esistente', () => {
  const es = { giorni: { '2026-11-28': { peso: 71, pesoTs: '2026-11-28T09:00:00+01:00', pesoFonte: 'manuale' } } };
  const imp = { giorni: { '2026-11-28': { peso: 70, pesoTs: '2026-11-28T07:00:00+01:00', pesoFonte: 'Scale Up' } } };
  assert.deepStrictEqual(unisciMisure(es, imp), es);
});

test('array di campioni senza involucro accettato; BOM e spazi ignorati', () => {
  const campioni = JSON.parse(testo).campioni;
  assert.deepStrictEqual(importaSalute(JSON.stringify(campioni)), A.C7_importaSalute.atteso);
  assert.deepStrictEqual(importaSalute('﻿  ' + testo + '\n'), A.C7_importaSalute.atteso);
});

test('JSON non valido o senza campioni: errore leggibile', () => {
  assert.throws(() => importaSalute('non è json'), /JSON valido/);
  assert.throws(() => importaSalute('{"formato":"mazzini-salute"}'), /campioni/);
  assert.throws(() => importaSalute(''), /JSON valido/);
});

test('decodificaFrammento decodifica il payload', () => {
  const t = '{"campioni":[]}';
  assert.equal(decodificaFrammento(encodeURIComponent(t)), t);
});

test('C8_settimanaISO', () => {
  for (const c of A.C8_settimanaISO) assert.deepStrictEqual(settimanaISO(c.data), c.atteso);
});

test('C8_medieSettimanali', () => {
  const c = A.C8_medieSettimanali;
  const scenario = A.C8_aggiustamento.find((s) => s.id === c.input.scenario);
  const r = medieSettimanali(scenario.input.misure, c.input.campo).map((x) => ({ ...x, media: arrotonda(x.media, 2) }));
  assert.deepStrictEqual(r, c.atteso);
});

test('serie: ordinata e filtrata per intervallo', () => {
  const m = { giorni: { '2026-11-03': { peso: 3 }, '2026-11-01': { peso: 1 }, '2026-11-02': { vita: 80 } } };
  assert.deepStrictEqual(serie(m, 'peso'), [{ data: '2026-11-01', valore: 1 }, { data: '2026-11-03', valore: 3 }]);
  assert.deepStrictEqual(serie(m, 'peso', { da: '2026-11-02', a: '2026-11-30' }), [{ data: '2026-11-03', valore: 3 }]);
});

for (const c of A.C8_aggiustamento) {
  test(`C8_aggiustamento: ${c.id}`, () => {
    const { misure, ...opz } = c.input;
    assert.deepStrictEqual(suggerisciAggiustamento(misure, opz), c.atteso);
  });
}

test('TESTI_AGGIUSTAMENTO copre tutti i codici', () => {
  for (const c of A.C8_aggiustamento) assert.ok(TESTI_AGGIUSTAMENTO[c.atteso.codice].titolo);
  assert.equal(TESTI_AGGIUSTAMENTO.perfetto.titolo, 'Perfetto: non cambiare nulla');
  assert.equal(Object.keys(TESTI_AGGIUSTAMENTO).length, 7);
});
