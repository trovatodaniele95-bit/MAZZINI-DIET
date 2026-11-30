import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { arrotondaNutrienti } from '../../app/nutrizione/calcolo.js';
import { componiPiatto, TESTI_AVVISI } from '../../app/costruttore/regole.js';

const cat = catalogoProva();

test('C6: i sei casi del costruttore', () => {
  for (const caso of attesi().C6_costruttore) {
    const r = componiPiatto(cat, caso.input);
    assert.deepStrictEqual(
      r.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: v.ruolo, aggiuntaON: v.aggiuntaON })),
      caso.voci, caso.id,
    );
    assert.deepStrictEqual(arrotondaNutrienti(r.totali), caso.totali, caso.id);
    assert.deepStrictEqual(r.avvisi, caso.avvisi, caso.id);
  }
});

test('ogni avviso ha un testo', () => {
  for (const caso of attesi().C6_costruttore) for (const a of caso.avvisi) assert.ok(TESTI_AVVISI[a], a);
  assert.equal(TESTI_AVVISI['senza-d'], 'Proteina già grassa: niente porzione D (max 5 g di olio per cuocere).');
});

test('input non mutato e alimenti fuori tabella rifiutati', () => {
  const input = { a: 'pasta-semola', b: 'petto-pollo', c: [{ alimentoId: 'zucchine', grammi: 250 }], d: 'olio-evo' };
  const copia = structuredClone(input);
  componiPiatto(cat, input);
  assert.deepStrictEqual(input, copia);
  assert.throws(() => componiPiatto(cat, { a: 'zucchine' }), /tabella A/);
});

test('U17: nome predefinito di "Salva come ricetta"', async () => {
  const { nomePredefinito } = await import('../../app/costruttore/regole.js');
  assert.equal(nomePredefinito('Manzo magro', "Pasta all'uovo"), "Manzo magro con pasta all'uovo");
  assert.equal(nomePredefinito('Uova', ''), 'Uova');
  assert.equal(nomePredefinito('', 'Riso'), 'Riso');
  assert.equal(nomePredefinito(null, null), '');
});
