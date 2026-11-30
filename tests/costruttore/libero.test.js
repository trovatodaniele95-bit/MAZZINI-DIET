import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { arrotondaNutrienti } from '../../app/nutrizione/calcolo.js';
import { vistaGiorno } from '../../app/oggi/diario.js';
import { componiLibero, TESTI_AVVISI } from '../../app/costruttore/regole.js';
import {
  conPiatto, senzaPiatto, normalizzaPiatti, vociUsabili, vociDaRicetta, conPiattoLiberoNelGiorno, ORIGINE_LIBERO, CHIAVE_PIATTI,
} from '../../app/costruttore/piatti.js';
import { creaStore, backendMemoria, CHIAVI } from '../../app/nucleo/store.js';

const cat = catalogoProva();
const per100 = (id) => cat.alimenti.get(id).per100;

test('libero: più voci, totali calcolati dal codice e confronto con l\'obiettivo del pasto', () => {
  const voci = [{ alimentoId: 'pasta-semola', grammi: 120 }, { alimentoId: 'petto-pollo', grammi: 200 }, { alimentoId: 'zucchine', grammi: 300 }, { alimentoId: 'olio-evo', grammi: 10 }];
  const r = componiLibero(cat, voci, { tipo: 'OFF', pasto: 'pranzo' });
  const atteso = voci.reduce((s, v) => s + (per100(v.alimentoId).kcal * v.grammi) / 100, 0);
  assert.equal(arrotondaNutrienti(r.totali).kcal, Math.round(atteso));
  assert.equal(r.voci.length, 4);
  assert.ok(r.obiettivo && r.obiettivo.fascia.kcal[0] === 600);
});

test('libero: gli avvisi non bloccano e restano (kcal sopra, proteine basse, poche verdure)', () => {
  const r = componiLibero(cat, [{ alimentoId: 'pasta-semola', grammi: 300 }, { alimentoId: 'olio-evo', grammi: 40 }], { pasto: 'cena' });
  assert.ok(r.voci.length === 2 && r.totali.kcal > 650, 'il piatto si calcola comunque');
  for (const a of ['c-sotto-minimo', 'kcal-sopra', 'proteine-sotto']) assert.ok(r.avvisi.includes(a), a);
  assert.ok(r.obiettivo.scartoKcal > 0 && r.obiettivo.kcal === 'sopra');
  for (const a of r.avvisi) assert.ok(TESTI_AVVISI[a], a);
});

test('libero: avvisi sotto, manca-d, senza-d e max-settimana; altri slot senza obiettivo', () => {
  const s = componiLibero(cat, [{ alimentoId: 'zucchine', grammi: 100 }], { pasto: 'pranzo' });
  assert.ok(s.avvisi.includes('kcal-sotto') && s.obiettivo.scartoKcal < 0);
  const l = componiLibero(cat, [{ alimentoId: 'ceci-scatola', grammi: 200 }, { alimentoId: 'zucchine', grammi: 250 }], { pasto: 'pranzo' });
  assert.ok(l.avvisi.includes('manca-d'));
  const g = componiLibero(cat, [{ alimentoId: 'salmone', grammi: 150 }, { alimentoId: 'olio-evo', grammi: 15 }], { pasto: 'pranzo' });
  assert.ok(g.avvisi.includes('senza-d-oltre'));
  const m = catalogoProva();
  m.piano.tabelle.B.find((x) => x.alimentoId === 'petto-pollo').maxSettimana = true;
  assert.ok(componiLibero(m, [{ alimentoId: 'petto-pollo', grammi: 150 }], { pasto: 'pranzo' }).avvisi.includes('max-settimana'));
  const c = componiLibero(cat, [{ alimentoId: 'pasta-semola', grammi: 100 }], { pasto: 'colazione' });
  assert.equal(c.obiettivo, null);
  assert.deepEqual(c.avvisi, []);
});

test('libero: voci vuote o senza grammi non rompono nulla e l\'input non cambia', () => {
  const input = [{ alimentoId: 'pasta-semola', grammi: 0 }, { alimentoId: 'inesistente', grammi: 50 }];
  const copia = structuredClone(input);
  const r = componiLibero(cat, input, {});
  assert.equal(r.voci.length, 0);
  assert.equal(r.obiettivo, null);
  assert.deepEqual(input, copia);
});

test('piatti miei: salva, modifica, elimina, normalizza e alimenti scomparsi', () => {
  const voci = [{ alimentoId: 'pasta-semola', grammi: 100 }, { alimentoId: 'zucchine', grammi: 200 }];
  const a = conPiatto([], { nome: '  Pranzo   mensa ', voci }, 1000);
  assert.equal(a.piatto.nome, 'Pranzo mensa');
  const b = conPiatto(a.piatti, { id: a.piatto.id, nome: 'Mensa', voci: [{ alimentoId: 'zucchine', grammi: 50 }] }, 2000);
  assert.equal(b.piatti.length, 1);
  assert.equal(b.piatti[0].nome, 'Mensa');
  const c = conPiatto(b.piatti, { nome: 'Altro', voci }, 3000);
  assert.equal(c.piatti.length, 2);
  assert.notEqual(c.piatti[0].id, c.piatti[1].id);
  assert.equal(senzaPiatto(c.piatti, c.piatto.id).length, 1);
  assert.ok(conPiatto([], { nome: '', voci }).errore);
  assert.ok(conPiatto([], { nome: 'x', voci: [] }).errore);
  assert.deepEqual(normalizzaPiatti('sporco'), []);
  const u = vociUsabili(cat, { id: 'p', nome: 'p', voci: [...voci, { alimentoId: 'sparito', grammi: 10 }] });
  assert.equal(u.mancanti, 1);
  assert.equal(u.voci.length, 2);
});

test('piatti miei: persistenza nello store, backup e import di file vecchi', () => {
  assert.ok(CHIAVI.includes(CHIAVE_PIATTI));
  const s = creaStore({ backend: backendMemoria() });
  const { piatti } = conPiatto([], { nome: 'Mensa', voci: [{ alimentoId: 'pasta-semola', grammi: 100 }] });
  s.scrivi(CHIAVE_PIATTI, piatti);
  const backup = s.esporta(new Date('2026-11-30T10:00:00Z'));
  assert.deepEqual(backup.dati[CHIAVE_PIATTI], piatti);
  const s2 = creaStore({ backend: backendMemoria() });
  s2.importa(backup);
  assert.deepEqual(s2.leggi(CHIAVE_PIATTI, []), piatti);
  const vecchio = creaStore({ backend: backendMemoria() });
  vecchio.importa({ formato: 'mazzini-diet-backup', versione: 1, schema: 4, dati: { diario: {} } });
  assert.deepEqual(vecchio.leggi(CHIAVE_PIATTI, []), []);
  const sporco = s2.esamina({ formato: 'mazzini-diet-backup', versione: 1, schema: 4, dati: { 'piatti-miei': { non: 'un elenco' }, diario: {} } });
  assert.ok(sporco.scartate.some((x) => x.chiave === 'piatti-miei'));
});

test('da ricetta: ingredienti e grammi della ricetta (senza q.b.)', () => {
  const id = [...cat.ricette.keys()][0];
  const voci = vociDaRicetta(cat, id, { tipo: 'OFF', pasto: 'pranzo' });
  assert.ok(voci.length > 0 && voci.every((v) => v.grammi > 0));
  assert.ok(!voci.some((v) => v.alimentoId === 'aglio'));
});

test('aggiunta al diario di un giorno diverso da oggi, con origine riconoscibile e valori reali', () => {
  const giorno = '2026-12-03';
  const voci = [{ alimentoId: 'pasta-semola', grammi: 150 }, { alimentoId: 'petto-pollo', grammi: 180 }, { alimentoId: 'olio-evo', grammi: 20 }];
  const diario = conPiattoLiberoNelGiorno(cat, {}, giorno, 'cena', voci);
  assert.equal(diario[giorno].pasti.cena.origine, ORIGINE_LIBERO);
  assert.equal(diario[giorno].pasti.cena.voci.length, 3);
  assert.equal(diario['2026-12-02'], undefined);
  const v = vistaGiorno(cat, diario, giorno);
  const cena = v.pasti.find((p) => p.slot === 'cena');
  assert.equal(cena.origine, ORIGINE_LIBERO);
  assert.equal(cena.modificato, true);
  const atteso = voci.reduce((s, x) => s + (per100(x.alimentoId).kcal * x.grammi) / 100, 0);
  assert.equal(Math.round(cena.totali.kcal), Math.round(atteso));
  assert.throws(() => conPiattoLiberoNelGiorno(cat, {}, giorno, 'cena', []));
});
