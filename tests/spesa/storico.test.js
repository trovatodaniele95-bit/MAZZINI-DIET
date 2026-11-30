import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { generaSpesa } from '../../app/spesa/genera.js';
import {
  MAX_STORICO, vociDaArchiviare, leggiImporto, archiviaSpesa, totaliPerMese, vociFrequenti, selezioneDaSpesa,
} from '../../app/spesa/storico.js';

const cat = catalogoProva();
const lista = generaSpesa(cat, attesi().C4_spesa3giorni2persone.input);

test('F14: vociDaArchiviare tiene id e grammi, segna le spuntate e include le voci a mano', () => {
  const primo = lista.reparti[0].voci[0];
  const voci = vociDaArchiviare(lista, [{ id: 'm-1', testo: 'Detersivo' }], [primo.alimentoId, 'm-1']);
  assert.deepEqual(voci[0], { alimentoId: primo.alimentoId, grammi: primo.grammi, acquistato: true });
  assert.equal(voci.at(-1).testo, 'Detersivo');
  assert.equal(voci.at(-1).acquistato, true);
  assert.ok(voci.slice(1, -1).every((v) => v.acquistato === false));
  assert.ok(voci.every((v) => !('nome' in v)));
});

test('F14: leggiImporto accetta virgola, punto ed euro', () => {
  assert.equal(leggiImporto('12,50'), 12.5);
  assert.equal(leggiImporto('€ 7.3'), 7.3);
  assert.equal(leggiImporto(''), null);
  assert.equal(leggiImporto('abc'), null);
  assert.equal(leggiImporto('-3'), null);
});

test('F14: archiviaSpesa mette la più recente per prima, non muta e si ferma a 26', () => {
  let s = [];
  const copia = structuredClone(s);
  for (let i = 0; i < 30; i++) s = archiviaSpesa(s, { data: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, voci: [], totale: i });
  assert.equal(s.length, MAX_STORICO);
  assert.equal(s[0].totale, 29);
  assert.deepEqual([], copia);
  const uno = archiviaSpesa(undefined, { data: '2026-02-01', voci: [{ alimentoId: 'x', grammi: 1, acquistato: true }], selezione: { pasti: [] } });
  assert.equal(uno.length, 1);
  assert.equal(uno[0].totale, null);
});

test('F14: totali per mese e voci più frequenti', () => {
  let s = [];
  const v = (alimentoId, acquistato = true) => ({ alimentoId, grammi: 100, acquistato });
  s = archiviaSpesa(s, { data: '2026-10-28', voci: [v('a'), v('b')], totale: 40 });
  s = archiviaSpesa(s, { data: '2026-11-04', voci: [v('a'), v('c', false), { testo: 'Latte', acquistato: true }], totale: 32.5 });
  s = archiviaSpesa(s, { data: '2026-11-18', voci: [v('a'), { testo: 'latte', acquistato: true }], totale: null });
  assert.deepEqual(totaliPerMese(s), [
    { mese: '2026-11', totale: 32.5, spese: 2, conTotale: 1 },
    { mese: '2026-10', totale: 40, spese: 1, conTotale: 1 },
  ]);
  const f = vociFrequenti(s, 3);
  assert.deepEqual(f.map((x) => [x.chiave, x.volte]), [['a', 3], ['testo:latte', 2], ['b', 1]]);
});

test('F14: ricompra restituisce una copia della selezione salvata', () => {
  const sel = { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'r' }], tipi: { lun: 'ON' } };
  const s = archiviaSpesa([], { data: '2026-11-04', voci: [], selezione: sel });
  const r = selezioneDaSpesa(s[0]);
  assert.deepEqual(r, sel);
  r.pasti.push(1);
  assert.equal(s[0].selezione.pasti.length, 1);
  assert.equal(selezioneDaSpesa({ voci: [] }), null);
});
