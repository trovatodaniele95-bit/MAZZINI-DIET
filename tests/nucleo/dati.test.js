import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unisciRicetteUtente, creaCatalogo, caricaCatalogo, FILE_RICETTE } from '../../app/nucleo/dati.js';
import { leggiFixture } from '../aiuti/fixture.js';

const R = (id, extra = {}) => ({ id, nome: id, ...extra });

test('unisciRicetteUtente: sostituisce, nasconde, aggiunge (ordine base poi aggiunte)', () => {
  const base = [R('a'), R('b'), R('c')];
  const ru = { aggiunte: [R('z')], modificate: { b: R('b', { nome: 'B2' }) }, nascoste: ['c'] };
  const out = unisciRicetteUtente(base, ru);
  assert.deepEqual(out.map((r) => r.id), ['a', 'b', 'z']);
  assert.equal(out[1].nome, 'B2');
  assert.deepEqual(unisciRicetteUtente(base).map((r) => r.id), ['a', 'b', 'c']);
  assert.deepEqual(unisciRicetteUtente(base, undefined).length, 3);
  assert.equal(base.length, 3, 'input non modificato');
});

test('creaCatalogo con le fixture: Map e reparti ordinati', () => {
  const dati = {
    alimenti: leggiFixture('alimenti-prova.json'),
    reparti: [...leggiFixture('reparti-prova.json')].reverse(),
    piano: leggiFixture('piano-prova.json'),
    menu: leggiFixture('menu-prova.json'),
    ricette: leggiFixture('ricette-prova.json'),
  };
  const c = creaCatalogo(dati, { aggiunte: [R('mia')], modificate: {}, nascoste: [dati.ricette[0].id] });
  assert.ok(c.alimenti instanceof Map);
  assert.equal(c.alimenti.size, dati.alimenti.length);
  assert.ok(c.ricette instanceof Map);
  assert.equal(c.ricette.has(dati.ricette[0].id), false);
  assert.ok(c.ricette.has('mia'));
  const ordini = c.reparti.map((r) => r.ordine);
  assert.deepEqual(ordini, [...ordini].sort((a, b) => a - b));
});

function fetchFinto(mancanti = []) {
  const chiamate = [];
  const fn = async (url) => {
    chiamate.push(url);
    const nome = url.replace('http://prova/dati/', '');
    if (mancanti.includes(nome)) return { ok: false, status: 404, json: async () => { throw new Error('404'); } };
    const corpo = {
      'alimenti.json': leggiFixture('alimenti-prova.json'),
      'reparti.json': leggiFixture('reparti-prova.json'),
      'piano.json': leggiFixture('piano-prova.json'),
      'menu.json': leggiFixture('menu-prova.json'),
      'ricette/menu.json': leggiFixture('ricette-prova.json'),
    }[nome];
    if (!corpo) return { ok: false, status: 404, json: async () => { throw new Error('404'); } };
    return { ok: true, status: 200, json: async () => corpo };
  };
  fn.chiamate = chiamate;
  return fn;
}

test('caricaCatalogo: ricette mancanti (404) → elenco vuoto', async () => {
  const fetchFn = fetchFinto();
  const c = await caricaCatalogo({ fetchFn, base: 'http://prova/dati/' });
  assert.equal(c.ricette.size, leggiFixture('ricette-prova.json').length);
  assert.equal(fetchFn.chiamate.length, 4 + FILE_RICETTE.length);
  const senza = await caricaCatalogo({ fetchFn: fetchFinto(['ricette/menu.json']), base: 'http://prova/dati/' });
  assert.equal(senza.ricette.size, 0);
});

test('caricaCatalogo: file obbligatorio mancante → "Dati mancanti"', async () => {
  await assert.rejects(caricaCatalogo({ fetchFn: fetchFinto(['piano.json']), base: 'http://prova/dati/' }), /Dati mancanti: piano\.json/);
  const rete = async () => { throw new TypeError('offline'); };
  await assert.rejects(caricaCatalogo({ fetchFn: rete, base: 'http://prova/dati/' }), /Dati mancanti/);
});

test('caricaCatalogo applica le ricette utente e conserva i dati grezzi', async () => {
  const c = await caricaCatalogo({
    fetchFn: fetchFinto(),
    base: 'http://prova/dati/',
    ricetteUtente: { aggiunte: [R('utente-1')], modificate: {}, nascoste: [] },
  });
  assert.ok(c.ricette.has('utente-1'));
  const ricostruito = creaCatalogo(c.grezzo, undefined);
  assert.equal(ricostruito.ricette.has('utente-1'), false);
});
