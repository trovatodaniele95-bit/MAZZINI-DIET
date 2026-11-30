import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import {
  normalizzaPreferiti, alternaRicetta, alternaAlimento, èRicettaPreferita, èAlimentoPreferito,
  ultimeRicette, ultimiAlimenti, scorciatoie,
} from '../../app/ricette/preferiti.js';
import { elencoFiltrato } from '../../app/ricette/filtri.js';

test('F8: normalizzazione tollerante dei preferiti', () => {
  assert.deepStrictEqual(normalizzaPreferiti(undefined), { alimenti: [], ricette: [] });
  assert.deepStrictEqual(normalizzaPreferiti({ alimenti: [{ alimentoId: 'uova', grammiTipici: -3 }, 5], ricette: ['a', 'a', 7] }),
    { alimenti: [{ alimentoId: 'uova', grammiTipici: null }], ricette: ['a'] });
});

test('F8: alterna ricette e alimenti senza mutare l\'originale', () => {
  const p0 = { alimenti: [], ricette: [] };
  const p1 = alternaRicetta(p0, 'r1');
  assert.ok(èRicettaPreferita(p1, 'r1'));
  assert.deepStrictEqual(p0.ricette, []);
  assert.ok(!èRicettaPreferita(alternaRicetta(p1, 'r1'), 'r1'));
  const p2 = alternaAlimento(p1, 'zucchine', 250);
  assert.ok(èAlimentoPreferito(p2, 'zucchine'));
  assert.equal(p2.alimenti[0].grammiTipici, 250);
  assert.ok(!èAlimentoPreferito(alternaAlimento(p2, 'zucchine'), 'zucchine'));
});

const diario = {
  '2026-11-01': { scelte: { pranzo: 'r1', cena: 'r2' }, extra: [{ id: 'e1', nome: 'Uovo', voci: [{ alimentoId: 'uova', grammi: 60 }] }] },
  '2026-11-03': { scelte: { pranzo: 'r3', cena: 'r1' }, pasti: { cena: { voci: [{ alimentoId: 'zucchine', grammi: 200 }, { alimentoId: 'sale', grammi: 1, qb: true }] } } },
  'non-una-data': { scelte: { pranzo: 'rX' } },
};

test('F8: ultime ricette dal diario, più recente prima, senza doppioni e solo esistenti', () => {
  assert.deepStrictEqual(ultimeRicette(diario), ['r1', 'r3', 'r2']);
  assert.deepStrictEqual(ultimeRicette(diario, { max: 2 }), ['r1', 'r3']);
  assert.deepStrictEqual(ultimeRicette(diario, { esiste: (id) => id !== 'r1' }), ['r3', 'r2']);
  assert.deepStrictEqual(ultimeRicette({}), []);
});

test('F8: ultimi alimenti con i grammi dell\'ultima volta, q.b. esclusi', () => {
  assert.deepStrictEqual(ultimiAlimenti(diario), [{ alimentoId: 'zucchine', grammi: 200 }, { alimentoId: 'uova', grammi: 60 }]);
  assert.deepStrictEqual(ultimiAlimenti(diario, { filtro: (id) => id === 'uova' }), [{ alimentoId: 'uova', grammi: 60 }]);
});

test('F8: scorciatoie con preferiti prima dei recenti, senza doppioni', () => {
  const pref = { alimenti: [{ alimentoId: 'uova', grammiTipici: 120 }], ricette: [] };
  const s = scorciatoie(pref, ultimiAlimenti(diario));
  assert.deepStrictEqual(s.map((x) => [x.alimentoId, x.grammi, x.preferito]), [['uova', 120, true], ['zucchine', 200, false]]);
  assert.equal(scorciatoie(pref, ultimiAlimenti(diario), { max: 1 }).length, 1);
});

test('U15/F8: filtri combinati nell\'elenco ricette', () => {
  const cat = catalogoProva();
  const tutte = [...cat.ricette.values()];
  const base = { testo: '', categoria: null, pasto: null, tag: null, cucina: null, preferite: false, recenti: false };
  assert.equal(elencoFiltrato(cat, base).length, tutte.length);

  const uno = tutte[0];
  const due = tutte[1];
  const soloPref = elencoFiltrato(cat, { ...base, preferite: true }, { preferiti: [uno.id] });
  assert.deepStrictEqual(soloPref.map((x) => x.r.id), [uno.id]);
  // preferite + testo che non corrisponde: elenco vuoto (il filtro combinato è rispettato)
  assert.equal(elencoFiltrato(cat, { ...base, preferite: true, testo: 'zzzxxx' }, { preferiti: [uno.id] }).length, 0);

  const d = { '2026-11-02': { scelte: { pranzo: due.id, cena: uno.id } } };
  const rec = elencoFiltrato(cat, { ...base, recenti: true }, { diario: d });
  assert.deepStrictEqual(rec.map((x) => x.r.id), [uno.id, due.id]); // la cena è considerata più recente del pranzo
  // recenti ∩ preferite
  assert.deepStrictEqual(elencoFiltrato(cat, { ...base, recenti: true, preferite: true }, { diario: d, preferiti: [due.id] }).map((x) => x.r.id), [due.id]);

  // frigo: tutti gli ingredienti non base disponibili → la ricetta compare; il testo la può escludere
  const ing = [...new Set(uno.ingredienti.map((i) => i.alimentoId))].filter((id) => !cat.alimenti.get(id)?.base);
  const fr = elencoFiltrato(cat, base, { frigo: { disponibili: new Set(ing), maxMancanti: 0 } });
  assert.ok(fr.some((x) => x.r.id === uno.id && x.mancanti.length === 0));
  assert.equal(elencoFiltrato(cat, { ...base, testo: 'zzzxxx' }, { frigo: { disponibili: new Set(ing), maxMancanti: 0 } }).length, 0);
});
