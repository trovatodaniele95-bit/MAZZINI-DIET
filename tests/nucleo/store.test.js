import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaStore, backendMemoria, CHIAVI } from '../../app/nucleo/store.js';

test('leggi restituisce una copia del predefinito, scrivi/aggiorna/rimuovi/chiavi', () => {
  const backend = backendMemoria();
  const s = creaStore({ backend });
  const pre = { a: 1 };
  const letto = s.leggi('profilo', pre);
  assert.deepEqual(letto, { a: 1 });
  letto.a = 2;
  assert.equal(pre.a, 1);
  assert.equal(s.leggi('profilo'), undefined);

  s.scrivi('profilo', { nome: 'Prova' });
  assert.equal(backend.getItem('md1:profilo'), '{"nome":"Prova"}');
  assert.deepEqual(s.leggi('profilo', {}), { nome: 'Prova' });

  const r = s.aggiorna('diario', (d) => ({ ...d, x: 1 }), {});
  assert.deepEqual(r, { x: 1 });
  assert.deepEqual(s.chiavi().sort(), ['diario', 'profilo']);

  s.rimuovi('diario');
  assert.deepEqual(s.chiavi(), ['profilo']);
});

test('chiavi con altro prefisso sono ignorate; JSON corrotto → predefinito', () => {
  const backend = backendMemoria();
  backend.setItem('altro:x', '1');
  backend.setItem('md1:misure', '{rotto');
  const s = creaStore({ backend });
  assert.deepEqual(s.chiavi(), ['misure']);
  assert.deepEqual(s.leggi('misure', { giorni: {} }), { giorni: {} });
});

test('ascolta: chiave singola, jolly, annullamento', () => {
  const s = creaStore({ backend: backendMemoria() });
  const visti = [];
  const stop = s.ascolta('diario', (v, k) => visti.push(['d', k, v]));
  s.ascolta('*', (v, k) => visti.push(['*', k, v]));
  s.scrivi('diario', { a: 1 });
  s.scrivi('profilo', { nome: 'X' });
  assert.deepEqual(visti, [['d', 'diario', { a: 1 }], ['*', 'diario', { a: 1 }], ['*', 'profilo', { nome: 'X' }]]);
  stop();
  s.scrivi('diario', { a: 2 });
  assert.equal(visti.filter((v) => v[0] === 'd').length, 1);
});

test('quota esaurita → errore leggibile', () => {
  const backend = backendMemoria();
  backend.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); };
  const s = creaStore({ backend });
  assert.throws(() => s.scrivi('diario', {}), /Spazio esaurito/);
});

test('esporta/importa: andata e ritorno', () => {
  const a = creaStore({ backend: backendMemoria() });
  a.scrivi('profilo', { nome: 'Prova', altezzaCm: null });
  a.scrivi('diario', { '2026-11-30': { tipo: 'ON' } });
  a.scrivi('persone', [{ id: 'daniele', nome: 'Daniele', principale: true }]);
  const backup = a.esporta(new Date('2026-11-29T21:00:00Z'));
  assert.equal(backup.formato, 'diet-backup');
  assert.equal(backup.versione, 1);
  assert.equal(backup.esportatoIl, '2026-11-29T21:00:00.000Z');
  assert.deepEqual(Object.keys(backup.dati).sort(), ['diario', 'persone', 'profilo']);

  const b = creaStore({ backend: backendMemoria() });
  b.scrivi('profilo', { nome: 'Da sostituire' });
  b.scrivi('misure', { giorni: {} });
  const esito = b.importa(JSON.parse(JSON.stringify(backup)));
  assert.deepEqual(esito.chiavi.sort(), ['diario', 'persone', 'profilo']);
  assert.deepEqual(b.leggi('profilo'), { nome: 'Prova', altezzaCm: null });
  assert.deepEqual(b.leggi('diario'), { '2026-11-30': { tipo: 'ON' } });
  assert.deepEqual(b.leggi('misure'), { giorni: {} }); // chiavi assenti dal backup restano
  assert.deepEqual(b.esporta(new Date('2026-11-29T21:00:00Z')).dati.diario, backup.dati.diario);
});

test('importa: formato/versione errati e chiavi sconosciute', () => {
  const s = creaStore({ backend: backendMemoria() });
  assert.throws(() => s.importa(null));
  assert.throws(() => s.importa({ formato: 'altro', versione: 1, dati: {} }), /non è un backup/);
  assert.throws(() => s.importa({ formato: 'mazzini-diet-backup', versione: 2, dati: {} }), /Versione/);
  const e = s.importa({ formato: 'mazzini-diet-backup', versione: 1, dati: { sconosciuta: 1, dispensa: [] } });
  assert.deepEqual(e.chiavi, ['dispensa']);
  assert.deepEqual(s.chiavi(), ['dispensa']);
  assert.ok(CHIAVI.includes('salute-log'));
});

test('importa: un backup fatto prima del cambio di nome (formato "mazzini-diet-backup") si importa ancora', () => {
  const vecchio = { formato: 'mazzini-diet-backup', versione: 1, esportatoIl: '2026-11-22T08:00:00.000Z', dati: { dispensa: [] } };
  const s1 = creaStore({ backend: backendMemoria() });
  assert.deepEqual(s1.importa(vecchio).chiavi, ['dispensa']);
  // il formato nuovo si importa, ed è l'unico che l'app scrive
  const nuovo = s1.esporta(new Date('2026-11-30T09:00:00Z'));
  assert.equal(nuovo.formato, 'diet-backup');
  const s2 = creaStore({ backend: backendMemoria() });
  assert.deepEqual(s2.importa(nuovo).chiavi, ['dispensa']);
});
