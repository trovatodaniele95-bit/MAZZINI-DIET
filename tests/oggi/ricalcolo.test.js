import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { vistaGiorno, conExtra, conStatoPasto, copiaGiorno } from '../../app/oggi/diario.js';
import {
  pastoSupera, proponiRicalcolo, proposteRicalcolo, applicaRicalcolo, riduciVoci, vistaPianoPura, PASSO_G, QUOTA_MIN_PROTEINE,
} from '../../app/oggi/ricalcolo.js';
import { extraFuoriPiano, vociRicettaFuoriPiano } from '../../app/nutrizione/fuoripiano.js';

const cat = catalogoProva();
const DATA = '2026-11-30';

/** Diario con una voce rapida fuori piano nel pasto `slot`. */
function conSgarro(slot, stima, diario = {}) {
  const e = extraFuoriPiano(slot, { id: 'p1', nome: 'Sgarro', stima });
  return conExtra(diario, DATA, [...(diario[DATA]?.extra ?? []), e]);
}
const vista = (d) => vistaGiorno(cat, d, DATA);
const pasto = (v, slot) => v.pasti.find((p) => p.slot === slot);

test('fuori piano: le voci si sommano al pasto e ai totali del giorno', () => {
  const v0 = vista({});
  const v1 = vista(conSgarro('pranzo', { kcal: 300, proteine: 5, carboidrati: 40, grassi: 12 }));
  const p0 = pasto(v0, 'pranzo'); const p1 = pasto(v1, 'pranzo');
  assert.equal(p1.fuoriPiano.length, 1);
  assert.equal(p1.fuoriPiano[0].slot, 'pranzo');
  assert.ok(Math.abs(p1.totaliReali.kcal - (p0.totali.kcal + 300)) < 1e-9);
  assert.deepStrictEqual(p1.totali, p0.totali, 'le voci del pasto non cambiano');
  assert.ok(Math.abs(v1.totali.proiezione.kcal - (v0.totali.proiezione.kcal + 300)) < 1e-9);
  assert.ok(Math.abs(v1.totali.mangiato.kcal - 300) < 1e-9);
  assert.equal(pasto(v0, 'pranzo').fuoriPiano.length, 0, 'dati vecchi: nessun fuori piano');
});

test('fuori piano: alimento del database con grammi, ricetta scalata, validazioni', () => {
  const a = extraFuoriPiano('cena', { id: 'a', nome: 'Pasta', voci: [{ alimentoId: 'pasta-semola', grammi: '50' }] });
  assert.deepStrictEqual(a.voci, [{ alimentoId: 'pasta-semola', grammi: 50 }]);
  const v = vista(conExtra({}, DATA, [a]));
  assert.ok(pasto(v, 'cena').totaliReali.kcal > pasto(v, 'cena').totali.kcal);
  const voci = vociRicettaFuoriPiano([{ alimentoId: 'pasta-semola', grammi: 80 }, { alimentoId: 'sale', grammi: 0, qb: true }], 1.5);
  assert.deepStrictEqual(voci, [{ alimentoId: 'pasta-semola', grammi: 120 }]);
  assert.throws(() => extraFuoriPiano('cena', { nome: '', stima: { kcal: 100 } }), /nome/);
  assert.throws(() => extraFuoriPiano('cena', { nome: 'x', stima: { kcal: 0 } }), /kcal/);
  assert.throws(() => extraFuoriPiano('cena', { nome: 'x', voci: [{ alimentoId: 'pasta-semola', grammi: 0 }] }), /quantità/);
  assert.throws(() => extraFuoriPiano('boh', { nome: 'x', stima: { kcal: 10 } }), /sconosciuto/);
});

test('fuori piano: copiaGiorno e conExtra conservano il pasto di appartenenza', () => {
  const d = conSgarro('pranzo', { kcal: 200 });
  assert.equal(d[DATA].extra[0].slot, 'pranzo');
  const copia = copiaGiorno(d, DATA, '2026-12-01');
  assert.equal(copia['2026-12-01'].extra[0].slot, 'pranzo');
  assert.equal(vistaGiorno(cat, copia, '2026-12-01').pasti.find((p) => p.slot === 'pranzo').fuoriPiano.length, 1);
});

test('pasto in regola o con differenza minima: nessun avviso', () => {
  assert.equal(pastoSupera(pasto(vista({}), 'pranzo')).supera, false);
  assert.equal(pastoSupera(pasto(vista(conSgarro('pranzo', { kcal: 10 })), 'pranzo')).supera, false);
  assert.equal(pastoSupera(pasto(vista(conSgarro('pranzo', { kcal: 300 })), 'pranzo')).supera, true);
});

test('ricalcolo: eccesso assorbito tutto dalla cena (successivo)', () => {
  const d = conSgarro('pranzo', { kcal: 150, carboidrati: 20, grassi: 5 });
  const v = vista(d);
  const pr = proponiRicalcolo(v, 'pranzo', 'successivo');
  assert.ok(pr, 'proposta presente');
  assert.equal(pr.slot, 'cena');
  assert.equal(pr.completo, true);
  assert.ok(pr.residuo.kcal < 20);
  const tolte = pr.pasto.prima.kcal - pr.pasto.dopo.kcal;
  assert.ok(Math.abs(tolte - 150) < 25, `kcal tolte ${tolte}`);
  // nessun grasso (D) nella cena di prova: si riducono i carboidrati (A), mai le verdure (C)
  assert.ok(pr.modifiche.every((m) => m.ruolo === 'A' || m.ruolo === 'B'));
  assert.ok(!pr.modifiche.some((m) => m.ruolo === 'C'));
  // il giorno si avvicina all'obiettivo di quanto tolto
  assert.ok(Math.abs((pr.giorno.prima.kcal - pr.giorno.dopo.kcal) - tolte) <= 1);
});

test('ricalcolo: passi di 5 g, nessuna voce sotto 0, grassi (D) prima dei carboidrati (A)', () => {
  // eccesso nella cena, si riduce il pranzo (ha olio D e pasta A)
  const v = vista(conSgarro('cena', { kcal: 60, grassi: 6 }));
  const pr = proponiRicalcolo(v, 'cena', 'precedente');
  assert.equal(pr.slot, 'pranzo');
  for (const m of pr.modifiche) {
    assert.ok(m.a >= 0);
    assert.equal(arrotondaPasso(m.da - m.a), 0, `${m.nome}: ${m.da} → ${m.a}`);
  }
  const olio = pr.modifiche.find((m) => m.alimentoId === 'olio-evo');
  const pasta = pr.modifiche.find((m) => m.alimentoId === 'pasta-semola');
  assert.ok(olio && olio.a < olio.da, 'prima i grassi');
  assert.ok(olio.da - olio.a >= PASSO_G);
  assert.ok(pasta, 'il resto dai carboidrati');
  // l'olio è ridotto prima della pasta: finché l'olio ha ancora almeno un passo utile, la pasta non scende oltre il fine tuning
  assert.ok(pr.completo);
});
function arrotondaPasso(x) { return Math.round((x % PASSO_G) * 1000) / 1000; }

test('ricalcolo: eccesso solo in parte → residuo, proteine non sotto l\'80%', () => {
  const v = vista(conSgarro('pranzo', { kcal: 900, carboidrati: 90, grassi: 40 }));
  const piano = vistaPianoPura(cat, {}, DATA, {});
  const pr = proponiRicalcolo(v, 'pranzo', 'successivo', { vistaPiano: piano });
  assert.equal(pr.slot, 'cena');
  assert.equal(pr.completo, false);
  assert.ok(pr.residuo.kcal > 100, `residuo ${pr.residuo.kcal}`);
  const salmone = pr.vociNuove.find((x) => x.alimentoId === 'salmone');
  assert.ok(salmone.grammi >= 160 * QUOTA_MIN_PROTEINE - 1e-9, `salmone ${salmone.grammi}`);
  assert.equal(pr.vociNuove.find((x) => x.alimentoId === 'spinaci').grammi, 250, 'le verdure non si toccano');
  assert.ok(!pr.vociNuove.some((x) => x.grammi < 0));
  // patate azzerate e quindi tolte dall'elenco, ma mai valori negativi
  assert.ok(pr.vociNuove.every((x) => x.qb || x.grammi > 0));
});

test('ricalcolo: pasto già mangiato o saltato escluso; "precedente" ricalcola il pranzo', () => {
  const eccesso = { kcal: 300, grassi: 10 };
  let d = conSgarro('cena', eccesso);
  const ok = proposteRicalcolo(vista(d), 'cena');
  assert.equal(ok.successivo, null, 'dopo la cena non c\'è un altro pasto principale');
  assert.equal(ok.precedente.slot, 'pranzo');
  d = conStatoPasto(d, DATA, 'pranzo', 'mangiato');
  assert.equal(proposteRicalcolo(vista(d), 'cena').precedente, null, 'pranzo mangiato');
  d = conStatoPasto(d, DATA, 'pranzo', 'saltato');
  assert.equal(proposteRicalcolo(vista(d), 'cena').precedente, null, 'pranzo saltato');
  // sorgente pranzo, cena mangiata: nessuna azione successivo
  let e = conStatoPasto(conSgarro('pranzo', { kcal: 300 }), DATA, 'cena', 'mangiato');
  assert.equal(proposteRicalcolo(vista(e), 'pranzo').successivo, null);
  // il pasto in eccesso può essere già mangiato
  e = conStatoPasto(conSgarro('pranzo', { kcal: 300 }), DATA, 'pranzo', 'mangiato');
  assert.ok(proposteRicalcolo(vista(e), 'pranzo').successivo);
  // pasti fissi mai toccati: un eccesso a colazione si recupera da pranzo, non c'è "precedente"
  const c = proposteRicalcolo(vista(conSgarro('colazione', { kcal: 300 })), 'colazione');
  assert.equal(c.precedente, null);
  assert.equal(c.successivo.slot, 'pranzo');
});

test('ricalcolo: applicazione scrive le voci (origine ricalcolo) e l\'eccesso risulta assorbito', () => {
  const d = conSgarro('pranzo', { kcal: 150, carboidrati: 20, grassi: 5 });
  const v = vista(d);
  const pr = proponiRicalcolo(v, 'pranzo', 'successivo');
  const nuovo = applicaRicalcolo(d, DATA, pr);
  assert.equal(nuovo[DATA].pasti.cena.origine, 'ricalcolo');
  const v2 = vista(nuovo);
  const cena = pasto(v2, 'cena');
  assert.equal(cena.modificato, true);
  assert.ok(Math.abs(cena.totali.kcal - pr.pasto.dopo.kcal) <= 1);
  assert.ok(Math.abs(v2.totali.proiezione.kcal - pr.giorno.dopo.kcal) <= 1);
  // non si propone di nuovo: l'eccesso del pranzo è già stato recuperato dalla cena
  assert.equal(proponiRicalcolo(v2, 'pranzo', 'successivo'), null);
  // il diario di partenza non è modificato
  assert.equal(d[DATA].pasti, undefined);
  // un secondo sgarro si somma al residuo ancora da recuperare e rispetta il limite sulle proteine del piano
  const d3 = conExtra(nuovo, DATA, [...nuovo[DATA].extra, extraFuoriPiano('pranzo', { id: 'p2', nome: 'Altro', stima: { kcal: 900 } })]);
  const v3 = vista(d3);
  const pr3 = proponiRicalcolo(v3, 'pranzo', 'successivo', { vistaPiano: vistaPianoPura(cat, d3, DATA, {}) });
  assert.ok(pr3);
  assert.ok(pr3.vociNuove.find((x) => x.alimentoId === 'salmone').grammi >= 128 - 1e-9);
});

test('riduciVoci: funzione pura, qb e voci non riducibili invariati', () => {
  const voci = [
    { alimentoId: 'a', grammi: 100, ruolo: 'A', nutrienti: { kcal: 350, proteine: 10, carboidrati: 70, grassi: 1, fibre: 0 } },
    { alimentoId: 'd', grammi: 10, ruolo: 'D', nutrienti: { kcal: 90, proteine: 0, carboidrati: 0, grassi: 10, fibre: 0 } },
    { alimentoId: 'c', grammi: 200, ruolo: 'C', nutrienti: { kcal: 40, proteine: 2, carboidrati: 6, grassi: 0, fibre: 4 } },
    { alimentoId: 'q', grammi: 0, ruolo: 'extra', qb: true, nutrienti: { kcal: 0, proteine: 0, carboidrati: 0, grassi: 0, fibre: 0 } },
  ];
  const r = riduciVoci(voci, voci, 100);
  assert.equal(r.voci.find((x) => x.alimentoId === 'c').grammi, 200);
  assert.ok(r.voci.find((x) => x.alimentoId === 'q').qb);
  assert.ok((r.voci.find((x) => x.alimentoId === 'd')?.grammi ?? 0) < 10);
  assert.ok(Math.abs(r.tolte.kcal - 100) < 50);
  assert.deepStrictEqual(riduciVoci(voci, voci, 0).modifiche, []);
});
