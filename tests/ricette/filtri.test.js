import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { normalizza, cercaRicette, cosaHoInFrigo, kcalRicettaOFF } from '../../app/ricette/filtri.js';

const cat = catalogoProva();
const tutte = [...cat.ricette.values()];

test('normalizza: accenti, maiuscole, spazi', () => {
  assert.equal(normalizza('  GNÒCCHI   al  Pomodoro '), 'gnocchi al pomodoro');
  assert.equal(normalizza('Perché'), 'perche');
});

test('C9: cosa ho in frigo (senza le ricette del menù)', () => {
  const ricette = tutte.filter((r) => r.categoria !== 'menu');
  for (const caso of attesi().C9_frigo) {
    const r = cosaHoInFrigo(cat, caso.input.disponibili, { maxMancanti: caso.input.maxMancanti, ricette });
    assert.deepStrictEqual(r, caso.atteso);
  }
});

test('cosaHoInFrigo usa di default tutte le ricette del catalogo', () => {
  const r = cosaHoInFrigo(cat, [], { maxMancanti: 99 });
  assert.equal(r.length, cat.ricette.size);
});

test('cercaRicette: "gnocchi" e "GNÒCCHI" trovano la stessa ricetta', () => {
  const gnocchi = {
    id: 'primi-gnocchi-pomodoro', nome: 'Gnocchi al pomodoro', categoria: 'primi', pasti: ['pranzo'], cucina: 'italiana',
    tag: ['gnocchi', 'veloce'], ingredienti: [{ alimentoId: 'patate', grammi: 200, ruolo: 'A' }],
  };
  const elenco = [...tutte, gnocchi];
  const a = cercaRicette(elenco, { testo: 'gnocchi' }, cat);
  const b = cercaRicette(elenco, { testo: 'GNÒCCHI' }, cat);
  assert.deepStrictEqual(a.map((r) => r.id), ['primi-gnocchi-pomodoro']);
  assert.deepStrictEqual(b.map((r) => r.id), a.map((r) => r.id));
});

test('cercaRicette: più parole in AND, anche sugli ingredienti', () => {
  const uno = cercaRicette(tutte, { testo: 'pasta' }, cat).map((r) => r.id);
  const due = cercaRicette(tutte, { testo: 'pasta pollo' }, cat).map((r) => r.id);
  assert.ok(uno.length > due.length);
  assert.ok(due.every((id) => uno.includes(id)));
  assert.ok(due.includes('prova-pasta-pollo'));
  assert.deepStrictEqual(cercaRicette(tutte, { testo: 'pasta xyz' }, cat), []);
  const perIngrediente = cercaRicette(tutte, { testo: 'zucchine' }, cat).map((r) => r.id);
  assert.ok(perIngrediente.includes('prova-pasta-pollo'));
});

test('cercaRicette: filtri combinati e ordinamento per nome', () => {
  const primi = cercaRicette(tutte, { categoria: 'primi' }, cat);
  assert.ok(primi.length > 0 && primi.every((r) => r.categoria === 'primi'));
  const nomi = primi.map((r) => r.nome);
  assert.deepStrictEqual(nomi, [...nomi].sort((x, y) => x.localeCompare(y, 'it')));
  const combinato = cercaRicette(tutte, { categoria: 'primi', pasto: 'cena', tag: ['carne-bianca'], cucina: 'italiana', testo: 'pollo' }, cat);
  assert.ok(combinato.length > 0);
  assert.ok(combinato.every((r) => r.categoria === 'primi' && r.pasti.includes('cena') && r.tag.includes('carne-bianca')));
  assert.deepStrictEqual(cercaRicette(tutte, { tag: ['carne-bianca', 'tag-inesistente'] }, cat), []);
});

test('cercaRicette: kcalMax usa le kcal OFF arrotondate', () => {
  const pp = cat.ricette.get('prova-pasta-pollo');
  assert.equal(kcalRicettaOFF(cat, pp), 609);
  assert.ok(cercaRicette(tutte, { kcalMax: 609 }, cat).some((r) => r.id === pp.id));
  assert.ok(!cercaRicette(tutte, { kcalMax: 608 }, cat).some((r) => r.id === pp.id));
  assert.throws(() => cercaRicette(tutte, { kcalMax: 600 }));
});
