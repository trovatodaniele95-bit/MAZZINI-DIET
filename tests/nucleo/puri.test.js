import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formattaNumero, formattaMacro, formattaKcal, formattaQuantita } from '../../app/nucleo/numeri.js';
import { settimanaISO, giornoSettimana, lunediDi, aggiungiGiorni, oggiISO, formattaData, GIORNI, NOMI_GIORNI } from '../../app/nucleo/date.js';
import { analizzaRotta } from '../../app/nucleo/router.js';
import { SCHERMATE } from '../../app/nucleo/registro.js';
import { leggiFixture } from '../aiuti/fixture.js';

test('formattaNumero: raggruppa da 1.000 e usa la virgola', () => {
  assert.equal(formattaNumero(2475), '2.475');
  assert.equal(formattaNumero(49.8, 1), '49,8');
  assert.equal(formattaNumero(1234567.891, 2), '1.234.567,89');
  assert.equal(formattaNumero(-1500), '-1.500');
  assert.equal(formattaNumero(999), '999');
  assert.equal(formattaNumero(-0.2), '0');
});

test('formattaMacro, formattaKcal, formattaQuantita', () => {
  assert.equal(formattaMacro(50), '50');
  assert.equal(formattaMacro(49.84), '49,8');
  assert.equal(formattaMacro(1234.5), '1.234,5');
  assert.equal(formattaKcal(2475.4), '2.475 kcal');
  assert.equal(formattaQuantita(3.8), '3,8 g');
  assert.equal(formattaQuantita(200, { ml: true }), '200 ml');
  assert.equal(formattaQuantita(115), '115 g');
  assert.equal(formattaQuantita(1250), '1.250 g');
});

test('settimanaISO coincide con attesi.json (C8_settimanaISO)', () => {
  const casi = leggiFixture('attesi.json').casi.C8_settimanaISO;
  assert.ok(casi.length >= 5);
  for (const { data, atteso } of casi) assert.deepEqual(settimanaISO(data), atteso, data);
});

test('date: giorno della settimana, lunedì, somma di giorni', () => {
  assert.equal(giornoSettimana('2026-11-30'), 'lun');
  assert.equal(giornoSettimana('2026-11-29'), 'dom');
  assert.equal(lunediDi('2026-11-29'), '2026-11-23');
  assert.equal(aggiungiGiorni('2026-11-30', -1), '2026-11-29');
  assert.equal(aggiungiGiorni('2026-02-28', 1), '2026-03-01');
  assert.equal(aggiungiGiorni('2026-10-25', 1), '2026-10-26'); // cambio ora legale
  assert.equal(oggiISO(new Date(2026, 10, 5, 23, 59)), '2026-11-05');
  assert.equal(GIORNI.length, 7);
  assert.equal(NOMI_GIORNI[0], 'Lunedì');
  assert.equal(formattaData('2026-11-30'), 'lun 30 nov');
  assert.equal(formattaData('2026-11-30', 'lungo'), 'Lunedì 30 novembre 2026');
  assert.equal(formattaData('2026-11-05', 'giorno-mese'), '05/11');
  assert.throws(() => giornoSettimana('ieri'));
});

test('analizzaRotta: esempi di SPEC §5.12', () => {
  const oggi = { schermata: 'oggi', parametri: [] };
  assert.deepEqual(analizzaRotta(''), oggi);
  assert.deepEqual(analizzaRotta('#'), oggi);
  assert.deepEqual(analizzaRotta('#/'), oggi);
  assert.deepEqual(analizzaRotta('#/ricette/primi-x'), { schermata: 'ricette', parametri: ['primi-x'] });
  assert.deepEqual(analizzaRotta('#/importa/%7B%22a%22%7D'), { schermata: 'importa', parametri: ['%7B%22a%22%7D'] });
  assert.deepEqual(analizzaRotta('#/inesistente/x'), oggi);
  assert.deepEqual(analizzaRotta('#/oggi/2026-11-30'), { schermata: 'oggi', parametri: ['2026-11-30'] });
  assert.deepEqual(analizzaRotta(undefined), oggi);
});

test('registro: 9 schermate, 5 nella tab bar (Oggi, Settimana, Ricette, Spesa, Progressi)', () => {
  assert.equal(SCHERMATE.length, 9);
  assert.deepEqual(SCHERMATE.filter((s) => s.tab).map((s) => s.id), ['oggi', 'settimana', 'ricette', 'spesa', 'progressi']);
});
