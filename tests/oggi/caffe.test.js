import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { vistaGiorno, conCaffe, conStatoPasto, conStatoTutti, prossimoPasto, copiaGiorno } from '../../app/oggi/diario.js';
import { caffeDelPiano, caffeBevuti } from '../../app/oggi/caffe.js';
import { pastoSupera, proponiRicalcolo, applicaRicalcolo } from '../../app/oggi/ricalcolo.js';

const cat = catalogoProva();
const D = '2026-11-30';
const vista = (d) => vistaGiorno(cat, d, D);
const caffe = (v) => v.pasti.find((p) => p.slot === 'caffe');
const bevi = (d, ora = null) => conCaffe(d, D, 3, { aggiungi: ora });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('caffè: i caffè del piano si leggono dal nome del pasto', () => {
  assert.equal(caffeDelPiano('3 caffè (½ bustina di zucchero ciascuno)'), 3);
  assert.equal(caffeDelPiano('2 caffè'), 2);
  assert.equal(caffeDelPiano('Caffè'), 3);
});

test('caffè: senza dati nuovi il pasto è intero e da bere (comportamento di sempre)', () => {
  const v = vista({});
  const c = caffe(v);
  assert.equal(c.stato, 'previsto');
  assert.equal(c.caffe.bevuti, 0);
  assert.equal(c.caffe.piano, 3);
  near(v.totali.mangiato.kcal, 0);
  near(v.totali.proiezione.kcal, v.totali.piano.kcal);
});

test('caffè: 1 di 3 bevuto, gli altri restano da bere e contano nella proiezione', () => {
  const d = bevi({}, '08:15');
  assert.deepStrictEqual(d[D].caffe, [{ ora: '08:15' }]);
  const v = vista(d);
  const c = caffe(v);
  assert.equal(c.stato, 'previsto');
  assert.equal(c.caffe.bevuti, 1);
  near(v.totali.mangiato.kcal, c.totali.kcal / 3);
  near(v.totali.proiezione.kcal, vista({}).totali.proiezione.kcal);
  assert.deepStrictEqual(c.caffe.ore, ['08:15']);
  near(c.caffe.unita.kcal, c.totali.kcal / 3);
  assert.equal(c.caffe.vociUnita[0].grammi, 2.5);
  assert.equal(prossimoPasto(v)?.slot === 'caffe', false, 'il caffè non è il prossimo pasto');
});

test('caffè: tutti e tre diventano mangiato da soli', () => {
  let d = {};
  for (let i = 0; i < 3; i++) d = bevi(d, `0${8 + i}:00`);
  const v = vista(d);
  assert.equal(caffe(v).stato, 'mangiato');
  assert.equal(d[D].pasti.caffe.stato, 'mangiato');
  near(v.totali.mangiato.kcal, caffe(v).totali.kcal);
  assert.equal(caffe(v).caffe.extra, 0);
  assert.equal(pastoSupera(caffe(v)).supera, false);
});

test('caffè: oltre il piano è un eccesso, entra nei totali e nel ricalcolo', () => {
  let d = {};
  for (let i = 0; i < 6; i++) d = bevi(d);
  const v = vista(d);
  const c = caffe(v);
  assert.equal(c.caffe.extra, 3);
  near(c.totaliReali.kcal, c.totali.kcal * 2);
  near(v.totali.mangiato.kcal, c.totali.kcal * 2);
  near(v.totali.proiezione.kcal, vista({}).totali.proiezione.kcal + c.totali.kcal);
  const { supera, eccesso } = pastoSupera(c);
  assert.equal(supera, true);
  near(eccesso.kcal, c.totali.kcal);
  // la cena (ancora da mangiare) assorbe l'eccesso come per ogni sgarro
  const prop = proponiRicalcolo(v, 'caffe', 'precedente');
  assert.ok(prop && prop.slot === 'cena');
  assert.ok(prop.modifiche.length > 0);
  const nuovo = applicaRicalcolo(d, D, prop);
  assert.equal(nuovo[D].pasti.cena.origine, 'ricalcolo');
  assert.deepStrictEqual(nuovo[D].caffe, d[D].caffe);
});

test('caffè: Annulla = togliere l\'ultimo, anche da 4 a 3', () => {
  let d = {};
  for (let i = 0; i < 4; i++) d = bevi(d);
  assert.equal(caffe(vista(d)).caffe.extra, 1);
  d = conCaffe(d, D, 3, { togli: true });
  assert.equal(caffe(vista(d)).caffe.extra, 0);
  assert.equal(caffe(vista(d)).stato, 'mangiato');
  d = conCaffe(d, D, 3, { togli: true });
  assert.equal(caffe(vista(d)).stato, 'previsto');
  assert.equal(d[D].pasti?.caffe, undefined);
  d = conCaffe(conCaffe(d, D, 3, { togli: true }), D, 3, { togli: true });
  assert.equal(d[D].caffe, undefined, 'a zero il campo sparisce');
});

test('caffè: dati vecchi con caffè "mangiato" = tutti bevuti; il primo cambio crea l\'elenco', () => {
  const vecchio = { [D]: { pasti: { caffe: { stato: 'mangiato' } } } };
  const v = vista(vecchio);
  assert.equal(caffe(v).caffe.bevuti, 3);
  assert.equal(caffe(v).stato, 'mangiato');
  near(v.totali.mangiato.kcal, caffe(v).totali.kcal);
  assert.equal(caffeBevuti(vecchio[D], 3).length, 3);
  const meno = conCaffe(vecchio, D, 3, { togli: true });
  assert.equal(meno[D].caffe.length, 2);
  assert.equal(caffe(vista(meno)).stato, 'previsto');
  const piu = conCaffe(vecchio, D, 3, { aggiungi: '17:00' });
  assert.equal(caffe(vista(piu)).caffe.extra, 1);
});

test('caffè: "Segna tutto come mangiato" riempie i caffè del piano; salta tiene i già bevuti', () => {
  const v = vista(conStatoTutti(bevi({}), D, ['caffe'], 'mangiato'));
  assert.equal(caffe(v).caffe.bevuti, 3);
  const s = vista(conStatoPasto(bevi({}), D, 'caffe', 'saltato'));
  assert.equal(caffe(s).stato, 'saltato');
  near(s.totali.proiezione.kcal, vista({}).totali.proiezione.kcal - caffe(s).totali.kcal * 2 / 3);
  const ripreso = bevi(conStatoPasto(bevi({}), D, 'caffe', 'saltato'));
  assert.equal(caffe(vista(ripreso)).stato, 'previsto');
});

test('caffè: non muta l\'input e la copia del giorno non porta i caffè bevuti', () => {
  const d0 = bevi({}, '09:00');
  const copia = structuredClone(d0);
  conCaffe(d0, D, 3, { togli: true });
  assert.deepStrictEqual(d0, copia);
  assert.equal(copiaGiorno({ [D]: { tipo: 'ON', ...d0[D] } }, D, '2026-12-01')['2026-12-01'].caffe, undefined);
});
