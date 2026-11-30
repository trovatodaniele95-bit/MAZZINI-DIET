import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { vociPasto } from '../../app/nutrizione/pasti.js';
import { cucinaPerPersone, personeAttive } from '../../app/spesa/cucina-per.js';

const cat = catalogoProva();
const p = (id, fattore, principale = false) => ({ id, nome: id, principale, fattore });
const ricettaId = cat.menu.giorni[0].pranzo[0];

test('W19: con 2 persone a fattore 1 e 1,2 i grammi sono 2,2 volte quelli del piano', () => {
  const voci = vociPasto(cat, ricettaId, { tipo: 'OFF', pasto: 'pranzo' });
  const r = cucinaPerPersone(voci, [p('a', 1, true), p('b', 1.2)]);
  assert.equal(r.persone, 2);
  assert.equal(r.moltiplicatore, 2.2);
  for (const [i, v] of voci.entries()) {
    if (v.qb) { assert.equal(r.voci[i].qb, true); continue; }
    const atteso = v.grammi * 2.2;
    assert.ok(Math.abs(r.voci[i].grammi - atteso) <= (atteso < 10 ? 0.06 : 0.5), `${v.alimentoId}: ${r.voci[i].grammi} contro ${atteso}`);
  }
});

test('W19: la porzione adeguata vale solo per la persona principale, le altre mangiano i grammi del piano', () => {
  const voci = [{ alimentoId: 'pasta-semola', grammi: 100 }];
  const r = cucinaPerPersone(voci, [p('a', 1, true), p('b', 1)], new Map([['pasta-semola', 80]]));
  assert.equal(r.voci[0].grammi, 180);
});

test('W19: persone attive = la principale più gli ospiti del pasto più affollato', () => {
  const persone = [p('a', 1, true), p('b', 1)];
  const store = (spesa) => ({ leggi: (k, d) => (k === 'persone' ? persone : k === 'spesa' ? spesa : d) });
  const pasti = [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'r', ospiti: 1 }, { giorno: 'lun', pasto: 'cena', ricettaId: 'r', ospiti: 3 }, { giorno: 'mar', pasto: 'cena', ricettaId: 'r' }];
  const attive = personeAttive(store({ selezione: { pasti } }));
  assert.equal(attive.length, 4);
  assert.equal(attive[0].id, 'a');
  assert.deepEqual(attive.slice(1).map((x) => x.nome), ['Ospite 1', 'Ospite 2', 'Ospite 3']);
  assert.equal(personeAttive(store(null)).length, 1);
  assert.equal(personeAttive(store({ selezione: { pasti: [] } })).length, 1);
});
