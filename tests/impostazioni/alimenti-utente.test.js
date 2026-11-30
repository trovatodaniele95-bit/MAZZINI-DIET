// Test degli alimenti utente e del codice a barre (F11): validazione, id, unione al catalogo, Open Food Facts, nutrizione.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validaEAN, leggiNumero, nuovoIdAlimento, costruisciAlimento, unisciAlimentiUtente, usiAlimento, parsaProdottoOFF, cercaProdottoOFF, URL_OFF,
} from '../../app/nucleo/alimenti-utente.js';
import { creaCatalogo } from '../../app/nucleo/dati.js';
import { calcolaVoci, sommaNutrienti } from '../../app/nutrizione/calcolo.js';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';

const BASE = [{ id: 'pasta-semola', nome: 'Pasta di semola', reparto: 'pasta-riso-cereali', per100: { kcal: 341, proteine: 13.5, carboidrati: 72.7, grassi: 1.2, fibre: 1.7 }, categoria: 'A', ml: false }];
const campiBuoni = { nome: 'Barretta proteica', reparto: 'colazione-dolci', kcal: '370', proteine: '30', carboidrati: '30', grassi: '12', fibre: '5', confezioneGrammi: '55', ean: '' };

test('leggiNumero accetta la virgola italiana e rifiuta il testo', () => {
  assert.equal(leggiNumero('12,5'), 12.5);
  assert.equal(leggiNumero(' 7 '), 7);
  assert.equal(leggiNumero(''), null);
  assert.equal(leggiNumero('abc'), null);
  assert.equal(leggiNumero(3), 3);
});

test('validaEAN: cifra di controllo, lunghezze, spazi', () => {
  assert.equal(validaEAN('8076800195057').ok, true); // EAN-13 reale (pasta Barilla)
  assert.equal(validaEAN('8076 8001 95057').ok, true);
  assert.equal(validaEAN('96385074').ok, true); // EAN-8
  assert.equal(validaEAN('8076800195058').ok, false);
  assert.match(validaEAN('12345').motivo, /8, 12, 13 o 14/);
  assert.match(validaEAN('80768abc01950').motivo, /cifre/);
  assert.equal(validaEAN('').ok, false);
});

test('nuovoIdAlimento: prefisso u-, accenti tolti, suffisso se esiste già', () => {
  assert.equal(nuovoIdAlimento('Yogurt  Greco 0%', []), 'u-yogurt-greco-0');
  assert.equal(nuovoIdAlimento('Yogurt', ['u-yogurt']), 'u-yogurt-2');
  assert.equal(nuovoIdAlimento('Yogurt', ['u-yogurt', 'u-yogurt-2']), 'u-yogurt-3');
  assert.equal(nuovoIdAlimento('Perché è così', []), 'u-perche-e-cosi');
  assert.equal(nuovoIdAlimento('???', []), 'u-alimento');
});

test('costruisciAlimento: alimento valido con lo schema del catalogo e fonte', () => {
  const r = costruisciAlimento(campiBuoni, { idEsistenti: ['pasta-semola'], repartiValidi: ['colazione-dolci'] });
  assert.ok(r.ok, JSON.stringify(r.errori));
  const a = r.alimento;
  assert.equal(a.id, 'u-barretta-proteica');
  assert.deepEqual(a.per100, { kcal: 370, proteine: 30, carboidrati: 30, grassi: 12, fibre: 5 });
  assert.equal(a.fonte, 'etichetta');
  assert.deepEqual(a.confezione, { grammi: 55, nome: 'confezione da 55 g' });
  assert.equal(a.ml, false);
  assert.equal(a.unita, null);
  assert.deepEqual(r.avvisi, []);
  const liquido = costruisciAlimento({ ...campiBuoni, liquido: true, confezioneGrammi: '' }, {});
  assert.equal(liquido.alimento.ml, true);
  assert.equal(liquido.alimento.confezione, null);
});

test('costruisciAlimento: errori per campo, fibre facoltative, macro oltre 100 g, avviso kcal incoerenti', () => {
  const r = costruisciAlimento({ nome: ' ', reparto: 'x', kcal: '', proteine: '-1', carboidrati: '101', grassi: 'a', ean: '123' }, { repartiValidi: ['colazione-dolci'] });
  assert.equal(r.ok, false);
  for (const c of ['nome', 'reparto', 'kcal', 'proteine', 'carboidrati', 'grassi', 'ean']) assert.ok(r.errori[c], c);
  assert.equal(r.errori.fibre, undefined);
  const troppi = costruisciAlimento({ ...campiBuoni, proteine: '50', carboidrati: '40', grassi: '30' }, {});
  assert.match(troppi.errori.grassi, /superano 100/);
  const incoerente = costruisciAlimento({ ...campiBuoni, kcal: '100' }, {});
  assert.ok(incoerente.ok);
  assert.equal(incoerente.avvisi.length, 1);
  const senzaFibre = costruisciAlimento({ ...campiBuoni, fibre: '' }, {});
  assert.equal(senzaFibre.alimento.per100.fibre, 0);
  assert.ok(costruisciAlimento({ ...campiBuoni, confezioneGrammi: '-5' }, {}).errori.confezioneGrammi);
  const conEan = costruisciAlimento({ ...campiBuoni, ean: '8076800195057' }, {});
  assert.equal(conEan.alimento.ean, '8076800195057');
});

test('modifica mantiene l\'id; unisciAlimentiUtente ignora voci malformate, id doppi e id senza prefisso', () => {
  const nuovo = costruisciAlimento(campiBuoni, {}).alimento;
  assert.equal(costruisciAlimento({ ...campiBuoni, nome: 'Altro nome' }, { id: nuovo.id }).alimento.id, nuovo.id);
  const unito = unisciAlimentiUtente(BASE, [nuovo, nuovo, { id: 'pasta-semola', per100: nuovo.per100 }, { id: 'u-rotto', per100: { kcal: 1 } }, null, { id: 'x-senza-prefisso', per100: nuovo.per100 }]);
  assert.deepEqual(unito.map((a) => a.id), ['pasta-semola', 'u-barretta-proteica']);
  assert.equal(unisciAlimentiUtente(BASE, []), BASE);
});

test('il catalogo include gli alimenti utente e il motore calcola i totali dai valori per 100 g', () => {
  const nuovo = costruisciAlimento(campiBuoni, {}).alimento;
  const catalogo = creaCatalogo({ alimenti: BASE, reparti: [], piano: null, menu: null, ricette: [] }, undefined, [nuovo]);
  assert.ok(catalogo.alimenti.has('u-barretta-proteica'));
  assert.ok(catalogo.alimenti.has('pasta-semola'));
  const voci = calcolaVoci(catalogo.alimenti, [{ alimentoId: 'u-barretta-proteica', grammi: 55 }]);
  const tot = sommaNutrienti(voci.map((v) => v.nutrienti));
  assert.ok(Math.abs(tot.kcal - 370 * 0.55) < 0.01);
  assert.ok(Math.abs(tot.proteine - 30 * 0.55) < 0.01);
});

test('contratto alimentiUtente: viaggia nel backup e ricompare nel catalogo dopo l\'import', () => {
  const nuovo = costruisciAlimento(campiBuoni, {}).alimento;
  const a = creaStore({ backend: backendMemoria() });
  a.scrivi('alimentiUtente', [nuovo]);
  const backup = a.esporta();
  assert.deepEqual(backup.dati.alimentiUtente, [nuovo]);
  const b = creaStore({ backend: backendMemoria() });
  b.importa(backup);
  const catalogo = creaCatalogo({ alimenti: BASE, reparti: [], piano: null, menu: null, ricette: [] }, undefined, b.leggi('alimentiUtente', []));
  assert.equal(catalogo.alimenti.get(nuovo.id).nome, 'Barretta proteica');
});

test('usiAlimento trova diario, dispensa e ricette', () => {
  const id = 'u-barretta-proteica';
  const usi = usiAlimento(id, {
    diario: { '2026-11-01': { extra: [{ voci: [{ alimentoId: id, grammi: 55 }] }] }, '2026-11-02': {} },
    dispensa: [{ alimentoId: id, grammi: 100 }],
    ricetteUtente: { aggiunte: [{ ingredienti: [{ alimentoId: id }] }], modificate: {} },
  });
  assert.deepEqual(usi, { diario: 1, dispensa: true, ricette: 1, totale: 3 });
  assert.equal(usiAlimento(id, {}).totale, 0);
});

const rispostaOFF = {
  status: 1,
  product: { product_name: 'Barretta', product_name_it: 'Barretta proteica', brands: 'Marca, Altra', nutriments: { 'energy-kcal_100g': 370, proteins_100g: 30, carbohydrates_100g: '30,5', fat_100g: 12, fiber_100g: 5 } },
};

test('parsaProdottoOFF: valori per 100 g, kJ convertiti, valori mancanti elencati, prodotto assente', () => {
  const p = parsaProdottoOFF(rispostaOFF);
  assert.equal(p.nome, 'Barretta proteica');
  assert.equal(p.marca, 'Marca');
  assert.deepEqual(p.per100, { kcal: 370, proteine: 30, carboidrati: 30.5, grassi: 12, fibre: 5 });
  assert.deepEqual(p.mancanti, []);
  const kj = parsaProdottoOFF({ status: 1, product: { nutriments: { energy_100g: 1000, proteins_100g: 10 } } });
  assert.equal(kj.per100.kcal, 239);
  assert.deepEqual(kj.mancanti, ['carboidrati', 'grassi']);
  assert.equal(parsaProdottoOFF({ status: 0, product: {} }), null);
  assert.equal(parsaProdottoOFF({}), null);
});

test('cercaProdottoOFF: ok, non trovato, errore HTTP, offline, timeout, codice errato; la richiesta contiene solo il codice', async () => {
  const chiamate = [];
  const fetchOk = async (url, opz) => { chiamate.push({ url, opz }); return { ok: true, status: 200, json: async () => rispostaOFF }; };
  const ok = await cercaProdottoOFF('8076800195057', { fetchFn: fetchOk, online: () => true });
  assert.equal(ok.stato, 'ok');
  assert.equal(ok.prodotto.per100.kcal, 370);
  assert.ok(chiamate[0].url.startsWith(URL_OFF + '8076800195057.json'));
  assert.ok(!chiamate[0].opz.headers.Authorization && !chiamate[0].opz.credentials, 'nessuna credenziale');

  const nonTrovato = await cercaProdottoOFF('8076800195057', { fetchFn: async () => ({ ok: false, status: 404 }), online: () => true });
  assert.equal(nonTrovato.stato, 'non-trovato');
  const stato0 = await cercaProdottoOFF('8076800195057', { fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ status: 0 }) }), online: () => true });
  assert.equal(stato0.stato, 'non-trovato');
  const http500 = await cercaProdottoOFF('8076800195057', { fetchFn: async () => ({ ok: false, status: 503 }), online: () => true });
  assert.equal(http500.stato, 'errore');
  const offline = await cercaProdottoOFF('8076800195057', { fetchFn: fetchOk, online: () => false });
  assert.equal(offline.stato, 'offline');
  const rete = await cercaProdottoOFF('8076800195057', { fetchFn: async () => { throw new TypeError('Failed to fetch'); }, online: () => true });
  assert.equal(rete.stato, 'offline');
  const lento = await cercaProdottoOFF('8076800195057', { fetchFn: (u, { signal }) => new Promise((_, rifiuta) => signal.addEventListener('abort', () => rifiuta(Object.assign(new Error('x'), { name: 'AbortError' })))), online: () => true, timeoutMs: 10 });
  assert.equal(lento.stato, 'errore');
  const errato = await cercaProdottoOFF('123', { fetchFn: fetchOk, online: () => true });
  assert.equal(errato.stato, 'codice-errato');
  assert.equal(chiamate.length, 1, 'con codice errato o offline non parte nessuna richiesta');
});
