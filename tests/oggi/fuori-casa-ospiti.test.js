// S2: pasto fuori casa dalla Settimana in Oggi, ospiti dell'ultimo momento scritti nel piano della data, voci della lista per il pasto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { vistaGiorno, prossimoPasto, conStatoPasto, conExtra } from '../../app/oggi/diario.js';
import { conFuoriCasa, conOspitiProgrammati, ospitiProgrammati, vocePiano } from '../../app/piano/settimana.js';
import { consumiDaDiario } from '../../app/spesa/dispensa.js';
import { mancantiPasto } from '../../app/spesa/consumi.js';
import { nuovoProdotto, eProdotto } from '../../app/spesa/genera.js';
import { testoWhatsApp } from '../../app/spesa/testo.js';
import { extraFuoriCasa } from '../../app/nutrizione/fuoricasa.js';

const cat = catalogoProva();
const D = '2026-11-30';
const piano = conFuoriCasa({}, D, 'pranzo', true);
const slot = (v, s) => v.pasti.find((p) => p.slot === s);

test('fuori casa dalla Settimana: in Oggi il pranzo non è una ricetta da mangiare, vale 0 kcal finché non si aggiunge ciò che si è mangiato', () => {
  const normale = vistaGiorno(cat, {}, D);
  const v = vistaGiorno(cat, {}, D, { pianoSettimana: piano });
  const p = slot(v, 'pranzo');
  assert.equal(p.fuori, true);
  assert.equal(p.stato, 'saltato');
  assert.equal(p.totaliReali.kcal, 0);
  assert.equal(slot(v, 'cena').fuori, false);
  assert.ok(v.totali.proiezione.kcal < normale.totali.proiezione.kcal - 300);
  assert.equal(slot(normale, 'pranzo').fuori, false);
  assert.notEqual(prossimoPasto(v)?.slot, 'pranzo');
});

test('fuori casa: le kcal sono quelle dell\'extra fuori casa legato al pasto (come il foglio Fuori casa)', () => {
  const e = { ...extraFuoriCasa('libera', { kcal: 800, proteine: 30 }, { id: 'f1' }), slot: 'pranzo' };
  const v = vistaGiorno(cat, conExtra({}, D, [e]), D, { pianoSettimana: piano });
  const p = slot(v, 'pranzo');
  assert.equal(Math.round(p.totaliReali.kcal), 800);
  assert.equal(p.fuoriPiano.length, 1);
  assert.equal(Math.round(v.totali.mangiato.kcal), 800);
});

test('fuori casa: un pasto segnato mangiato dal diario resta fuori casa e non finisce nello scarico manuale della dispensa', () => {
  const diario = conStatoPasto({}, D, 'pranzo', 'mangiato');
  const v = vistaGiorno(cat, diario, D, { pianoSettimana: piano });
  assert.equal(slot(v, 'pranzo').stato, 'saltato');
  const c = consumiDaDiario(cat, diario, D, D, { pianoSettimana: piano });
  assert.equal(c.find((x) => x.alimentoId === 'petto-pollo'), undefined);
});

test('fuori casa non vale nel giorno pizza', () => {
  const v = vistaGiorno(cat, { [D]: { pizza: true } }, D, { pianoSettimana: piano });
  assert.equal(slot(v, 'pranzo').fuori, false);
});

test('ospiti dell\'ultimo momento: scritti nel piano della data, li leggono Spesa e scarico; un pasto fuori casa non ha ospiti', () => {
  let p = conOspitiProgrammati({}, D, 'cena', 2);
  assert.equal(ospitiProgrammati(p, D, 'cena'), 2);
  assert.equal(vocePiano(p, D).ospiti.cena, 2);
  p = conOspitiProgrammati(p, D, 'cena', 0);
  assert.equal(ospitiProgrammati(p, D, 'cena'), 0);
  p = conFuoriCasa(conOspitiProgrammati({}, D, 'cena', 3), D, 'cena', true);
  assert.equal(ospitiProgrammati(p, D, 'cena'), 0);
});

test('lista per questo pasto: i mancanti diventano prodotti dal database (alimentoId, grammi, reparto) e il testo li mette nel reparto', () => {
  const v = vistaGiorno(cat, {}, D);
  const cena = slot(v, 'cena');
  const mancanti = mancantiPasto(cena, 3, [{ alimentoId: 'salmone', grammi: 200 }, { alimentoId: 'patate', grammi: 2000 }, { alimentoId: 'spinaci', grammi: 2000 }]);
  assert.deepEqual(mancanti.map((x) => [x.alimentoId, x.mancano]), [['salmone', 280]]);
  const voci = mancanti.map((x, i) => nuovoProdotto(cat.alimenti.get(x.alimentoId), x.mancano, { id: `m-${i}` }));
  assert.ok(voci.every(eProdotto));
  assert.equal(voci[0].alimentoId, 'salmone');
  assert.equal(voci[0].grammi, 280);
  assert.equal(voci[0].reparto, cat.alimenti.get('salmone').reparto);
  const testo = testoWhatsApp({ reparti: [], totaleVoci: 0 }, { titolo: 'Cena di oggi per 3 persone', vociManuali: voci, alimenti: cat.alimenti, reparti: cat.reparti });
  assert.match(testo, /Cena di oggi per 3 persone/);
  assert.match(testo, /Salmone 280 g/i);
});
