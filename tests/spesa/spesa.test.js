import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva, attesi } from '../aiuti/fixture.js';
import { generaSpesa, pastiDiGiorniInteri, PERSONE_PREDEFINITE } from '../../app/spesa/genera.js';
import { testoWhatsApp, linkWhatsApp } from '../../app/spesa/testo.js';

const cat = catalogoProva();
const A = attesi();

test('C4: tre giorni interi per 2 persone', () => {
  const c = A.C4_spesa3giorni2persone;
  assert.deepStrictEqual(generaSpesa(cat, c.input), c.atteso);
});

test('C5: un pranzo singolo per 3 persone', () => {
  const c = A.C5_pranzoSingolo3persone;
  assert.deepStrictEqual(generaSpesa(cat, c.input), c.atteso);
});

test('C5b: pranzo singolo con pasti fissi (solo la principale)', () => {
  const c = A.C5b_pranzoSingolo3persone_conFissi;
  assert.deepStrictEqual(generaSpesa(cat, c.input), c.atteso);
});

test('generaSpesa non modifica la richiesta', () => {
  const c = A.C4_spesa3giorni2persone;
  const copia = structuredClone(c.input);
  generaSpesa(cat, c.input);
  assert.deepStrictEqual(c.input, copia);
});

test('senza persona principale niente pasti fissi né dolce', () => {
  const c = A.C5b_pranzoSingolo3persone_conFissi;
  const persone = c.input.persone.map((p) => ({ ...p, principale: false }));
  assert.deepStrictEqual(generaSpesa(cat, { ...c.input, persone }), A.C5_pranzoSingolo3persone.atteso);
});

test('pastiDiGiorniInteri: pranzo e cena, opzione A o B', () => {
  assert.deepStrictEqual(pastiDiGiorniInteri(cat, ['lun', 'mar']), [
    { giorno: 'lun', pasto: 'pranzo', ricettaId: 'prova-pasta-pollo' },
    { giorno: 'lun', pasto: 'cena', ricettaId: 'prova-salmone-patate' },
    { giorno: 'mar', pasto: 'pranzo', ricettaId: 'prova-ceci-pasta' },
    { giorno: 'mar', pasto: 'cena', ricettaId: 'prova-merluzzo-pane' },
  ]);
  assert.equal(pastiDiGiorniInteri(cat, ['lun'], 1)[0].ricettaId, 'prova-riso-pollo');
});

test('persone predefinite: una sola principale', () => {
  assert.equal(PERSONE_PREDEFINITE.filter((p) => p.principale).length, 1);
});

test('testoWhatsApp sul risultato di C4', () => {
  const lista = generaSpesa(cat, A.C4_spesa3giorni2persone.input);
  const t = testoWhatsApp(lista, { titolo: 'lun–mer, 2 persone', vociManuali: [{ id: 'm-1', testo: 'Detersivo piatti', reparto: 'altro' }] });
  const righe = t.split('\n');
  assert.equal(righe[0], '*Spesa Mazzini Diet* – lun–mer, 2 persone');
  assert.equal(righe[1], '');
  assert.equal(righe[2], '*Frutta e verdura*');
  for (const r of [
    '- Banana 240 g (2 banane)',
    '- Aglio q.b.',
    '- Pasta di semola 240 g (1 × pacco da 500 g)',
    '- Alpro Mandorla senza zuccheri 2.040 ml (3 × brick da 1 L)',
    '*Da aggiungere*',
    '- Detersivo piatti',
  ]) assert.ok(righe.includes(r), 'manca: ' + r);
  assert.ok(!t.includes('Sale iodato'));
  assert.ok(!/Sale/.test(t), 'il sale è in dispensa');
  assert.ok(!t.includes('\n\n\n'));
  assert.ok(!t.endsWith('\n'));
});

test('testoWhatsApp: ml anche passando gli alimenti e senza voci manuali', () => {
  const lista = generaSpesa(cat, A.C4_spesa3giorni2persone.input);
  const copia = JSON.parse(JSON.stringify(lista));
  const t = testoWhatsApp(copia, { titolo: 'x', alimenti: cat.alimenti });
  assert.ok(t.includes('2.040 ml'));
  assert.ok(!t.includes('Da aggiungere'));
});

test('linkWhatsApp codifica il testo', () => {
  const l = linkWhatsApp('*Spesa* – a&b\n- Uova 6');
  assert.equal(l, 'https://wa.me/?text=' + encodeURIComponent('*Spesa* – a&b\n- Uova 6'));
  assert.ok(l.includes('%0A') && l.includes('%26') && l.includes('%20'));
  assert.ok(!l.includes(' ') && !l.includes('\n'));
});
