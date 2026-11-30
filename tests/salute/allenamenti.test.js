import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizzaSalute, importaSalute, unisciAllenamenti, nomeAllenamento } from '../../app/salute/importa.js';

const campioni = (lista) => JSON.stringify({ formato: 'mazzini-salute', versione: 1, campioni: lista });
const corsa = { tipo: 'allenamento', valore: 'HKWorkoutActivityTypeRunning', inizio: '2026-11-29T18:00:00+01:00', fine: '2026-11-29T18:52:00+01:00', fonte: 'Fitbit' };

test('F7: un allenamento diventa minuti e tipo del giorno', () => {
  const r = analizzaSalute(campioni([corsa]));
  assert.deepStrictEqual(r.allenamenti, { '2026-11-29': { minuti: 52, tipi: ['corsa'] } });
  assert.deepStrictEqual(r.giorni, {}); // non entra nelle misure
});

test('F7: la durata sostituisce la fine mancante', () => {
  const r = analizzaSalute(campioni([{ tipo: 'allenamento', valore: 'Tennis', durata: '1 h 15 min', inizio: '2026-11-28T18:00:00+01:00', fonte: 'google' }]));
  assert.deepStrictEqual(r.allenamenti['2026-11-28'], { minuti: 75, tipi: ['tennis'] });
});

test('F7: doppioni ignorati, sovrapposti uniti, allenamenti distinti sommati', () => {
  const r = analizzaSalute(campioni([
    corsa, corsa,
    { ...corsa, inizio: '2026-11-29T18:30:00+01:00', fine: '2026-11-29T19:00:00+01:00', valore: 'Palestra' },
    { ...corsa, inizio: '2026-11-29T07:00:00+01:00', fine: '2026-11-29T07:20:00+01:00', valore: 'Walking' },
  ]));
  assert.equal(r.duplicati, 1);
  // 18:00-18:52 unito a 18:30-19:00 = 60 min, più 20 min di camminata
  assert.deepStrictEqual(r.allenamenti['2026-11-29'], { minuti: 80, tipi: ['camminata', 'corsa', 'palestra'] });
});

test('F7: fonte non attiva ignorata, fonte vuota usata, intervallo negativo scartato', () => {
  const r = analizzaSalute(campioni([
    { ...corsa, fonte: 'Strava' },
    { ...corsa, inizio: '2026-11-27T18:00:00+01:00', fine: '2026-11-27T18:40:00+01:00', fonte: '' },
    { ...corsa, inizio: '2026-11-26T18:00:00+01:00', fine: '2026-11-26T17:00:00+01:00' },
  ]));
  assert.equal(r.ignorati.n, 1);
  assert.deepStrictEqual(Object.keys(r.allenamenti), ['2026-11-27']);
  assert.equal(r.motivi.intervallo, 1);
});

test('F7: importaSalute non cambia (niente allenamenti nel risultato pubblico)', () => {
  const r = importaSalute(campioni([corsa, { tipo: 'peso', valore: 70.5, unita: 'kg', inizio: '2026-11-29T07:00:00+01:00', fonte: 'Fitdays' }]));
  assert.deepStrictEqual(Object.keys(r), ['giorni', 'scartati']);
});

test('nomeAllenamento: alias italiani e nomi sconosciuti', () => {
  assert.equal(nomeAllenamento('HKWorkoutActivityTypeTraditionalStrengthTraining'), 'palestra');
  assert.equal(nomeAllenamento('Tennis'), 'tennis');
  assert.equal(nomeAllenamento('HKWorkoutActivityTypeSkatingSports'), 'skating sports');
  assert.equal(nomeAllenamento(''), 'allenamento');
});

test('unisciAllenamenti: massimo dei minuti, unione dei tipi, input intatto', () => {
  const es = { '2026-11-29': { minuti: 40, tipi: ['corsa'] } };
  const copia = structuredClone(es);
  const r = unisciAllenamenti(es, { '2026-11-29': { minuti: 52, tipi: ['corsa', 'palestra'] }, '2026-11-28': { minuti: 30, tipi: ['tennis'] } });
  assert.deepStrictEqual(r, { '2026-11-28': { minuti: 30, tipi: ['tennis'] }, '2026-11-29': { minuti: 52, tipi: ['corsa', 'palestra'] } });
  assert.deepStrictEqual(es, copia);
  assert.deepStrictEqual(unisciAllenamenti(r, r), r); // idempotente
});
