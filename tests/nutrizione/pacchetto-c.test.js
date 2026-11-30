// Pacchetto C: frequenze settimanali, divario, porzioni aggiustate, qualità del piatto, fuori casa, cena ON scalata (catalogo reale).
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from '../integrazione/aiuti.js';
import { vistaGiorno, conExtra } from '../../app/oggi/diario.js';
import { calcolaVoci, arrotondaNutrienti, sommaNutrienti } from '../../app/nutrizione/calcolo.js';
import { porzioniAggiustate, ripartisciKcalExtra } from '../../app/nutrizione/aggiustamento-porzioni.js';
import { contaSettimana, valutaSettimana, avvisiSettimana, frequenzeRicetta, testoSettimana } from '../../app/nutrizione/settimana.js';
import { chiudiDivario } from '../../app/nutrizione/suggerimenti.js';
import { fasciaPiatto, valutaPiatto } from '../../app/nutrizione/qualita.js';
import { extraFuoriCasa, SPRITZ_KCAL } from '../../app/nutrizione/fuoricasa.js';
import { effettoCenaON } from '../../app/nutrizione/cena-on.js';
import { vociPasto } from '../../app/nutrizione/pasti.js';

const cat = catalogoReale();
const LUN = '2026-11-30';
const SETTIMANA = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
const viste = (diario = {}, op = {}) => SETTIMANA.map((d) => vistaGiorno(cat, diario, d, op));

test('F1: contaSettimana conta i gruppi del menù di base (opzioni A)', () => {
  const c = contaSettimana(cat, viste());
  assert.equal(c.pastiContati, 14);
  assert.equal(c.frequenze.pizza, 0);
  assert.equal(c.frequenze.legumi, 4);
  assert.equal(c.frequenze.carneBianca, 2);
  assert.equal(c.frequenze.carneRossa, 2);
  assert.equal(c.frequenze.uova, 1);
  assert.equal(c.frequenze.latticini, 1);
  assert.equal(c.frequenze.pesce, 5, 'il menù di base dà 5 pasti con pesce (indicatore, non blocco)');
});

test('F1: un pasto saltato non conta; la pizza sì', () => {
  const base = contaSettimana(cat, viste());
  const diario = { [LUN]: { pasti: { pranzo: { stato: 'saltato' } } }, '2026-12-02': { pizza: true } };
  const c = contaSettimana(cat, viste(diario));
  assert.equal(c.pastiContati, 13 - 0, 'pranzo saltato -1; pizza sostituisce il pranzo di mercoledì con altro pasto, ma i pasti restano 2');
  assert.equal(c.frequenze.pizza, 1);
  assert.notDeepEqual(c.frequenze, base.frequenze);
});

test('F1: limiti (bresaola, salmone affumicato), spritz e dolci veri dagli extra preimpostati', () => {
  const c0 = contaSettimana(cat, viste());
  assert.deepEqual(Object.keys(c0.limiti).sort(), ['bresaola', 'salmone-affumicato']);
  let diario = {};
  diario = conExtra(diario, LUN, [{ id: 'a', nome: 'Spritz', preset: 'spritz', origine: 'fuori-casa', voci: [{ diretto: { kcal: SPRITZ_KCAL }, nome: 'Spritz', grammi: 0 }] }]);
  diario = conExtra(diario, '2026-12-01', [{ id: 'b', nome: 'Spritz', preset: 'spritz', voci: [{ diretto: { kcal: SPRITZ_KCAL }, nome: 'Spritz', grammi: 0 }] }, { id: 'c', nome: 'Spritz', preset: 'spritz', voci: [{ diretto: { kcal: 150 }, nome: 'Spritz', grammi: 0 }] }]);
  const c = contaSettimana(cat, viste(diario));
  assert.equal(c.spritz, 3);
  assert.ok(avvisiSettimana(c, cat).some((a) => a.id === 'spritz' && /fino a 2/.test(a.testo)));
});

test('F1: valutaSettimana segna sotto/ok/sopra e produce il testo compatto', () => {
  const righe = valutaSettimana(contaSettimana(cat, viste()), cat.piano);
  const per = Object.fromEntries(righe.map((r) => [r.id, r]));
  assert.equal(per.legumi.stato, 'ok');
  assert.equal(per.pesce.stato, 'sopra');
  assert.equal(per.pizza.stato, 'sotto');
  assert.equal(per.uova.min, 1); assert.equal(per.uova.max, 2);
  assert.match(testoSettimana(righe), /legumi 4\/4/);
});

test('F1: seconda pizza → avviso "niente dolce"; frequenzeRicetta per il badge', () => {
  const diario = { [LUN]: { pizza: true }, '2026-12-03': { pizza: true } };
  const c = contaSettimana(cat, viste(diario));
  assert.equal(c.frequenze.pizza, 2);
  assert.ok(avvisiSettimana(c, cat).some((a) => /Seconda pizza.*niente dolce/.test(a.testo)));
  assert.ok(frequenzeRicetta(cat, 'menu-lun-pranzo-a').has('legumi'));
  assert.equal(frequenzeRicetta(cat, 'non-esiste').size, 0);
});

test('F24: ripartisciKcalExtra somma sempre il totale', () => {
  assert.deepEqual(ripartisciKcalExtra(150), { pranzo: 75, cena: 75 });
  const r = ripartisciKcalExtra(151);
  assert.equal(r.pranzo + r.cena, 151);
  assert.deepEqual(ripartisciKcalExtra(0), { pranzo: 0, cena: 0 });
});

test('F24: porzioniAggiustate porta le kcal extra sul carboidrato A (passi di 5 g) e ricalcola i totali', () => {
  const v = vistaGiorno(cat, {}, '2026-12-01');
  const pranzo = v.pasti.find((p) => p.slot === 'pranzo');
  const agg = porzioniAggiustate(pranzo, 75, cat, cat.piano);
  const A = agg.voci.find((x) => x.ruolo === 'A');
  const A0 = pranzo.voci.find((x) => x.ruolo === 'A');
  assert.ok(A.grammi > A0.grammi);
  assert.equal(A.grammi % 5, 0);
  assert.equal(agg.voci.filter((x) => x.ruolo !== 'A').every((x, i) => x.grammi === pranzo.voci.filter((y) => y.ruolo !== 'A')[i].grammi), true);
  assert.ok(Math.abs(agg.adeguamento.kcalApplicate - 75) <= 20, `kcal applicate ${agg.adeguamento.kcalApplicate}`);
  const ricalcolo = sommaNutrienti(calcolaVoci(cat.alimenti, agg.voci).map((x) => x.nutrienti));
  assert.deepEqual(arrotondaNutrienti(agg.totali), arrotondaNutrienti(ricalcolo));
  assert.equal(agg.adeguamento.modifiche.length, 1);
});

test('F24: porzioniAggiustate non muta l\'input, con 0 kcal restituisce lo stesso pasto, il pane ON della cena non si tocca', () => {
  const v = vistaGiorno(cat, { '2026-12-01': { tipo: 'ON' } }, '2026-12-01');
  const cena = v.pasti.find((p) => p.slot === 'cena');
  const copia = structuredClone(cena);
  assert.equal(porzioniAggiustate(cena, 0, cat, cat.piano), cena);
  const agg = porzioniAggiustate(cena, 80, cat, cat.piano);
  assert.deepEqual(cena, copia);
  assert.equal(agg.voci.find((x) => x.aggiuntaON).grammi, 30);
});

test('F24: kcal negative riducono la porzione; il fattore è limitato', () => {
  const v = vistaGiorno(cat, {}, '2026-12-01');
  const pranzo = v.pasti.find((p) => p.slot === 'pranzo');
  const agg = porzioniAggiustate(pranzo, -75, cat, cat.piano);
  assert.ok(agg.voci.find((x) => x.ruolo === 'A').grammi < pranzo.voci.find((x) => x.ruolo === 'A').grammi);
  const enorme = porzioniAggiustate(pranzo, 5000, cat, cat.piano);
  assert.ok(enorme.voci.find((x) => x.ruolo === 'A').grammi <= Math.round(pranzo.voci.find((x) => x.ruolo === 'A').grammi * 1.6) + 5);
});

test('F24: vistaGiorno con aggiustaPorzioni sposta porzioni e obiettivo, senza toccare i pasti modificati a mano', () => {
  const senza = vistaGiorno(cat, {}, '2026-12-01', { aggiustamentoKcal: 150 });
  const con = vistaGiorno(cat, {}, '2026-12-01', { aggiustamentoKcal: 150, aggiustaPorzioni: true });
  assert.ok(con.totali.proiezione.kcal > senza.totali.proiezione.kcal + 100);
  assert.deepEqual(con.obiettivi, senza.obiettivi);
  const mod = vistaGiorno(cat, { '2026-12-01': { pasti: { pranzo: { voci: [{ alimentoId: 'pasta-semola', grammi: 100, ruolo: 'A' }] } } } }, '2026-12-01', { aggiustamentoKcal: 150, aggiustaPorzioni: true });
  assert.equal(mod.pasti.find((p) => p.slot === 'pranzo').adeguamento, null);
  assert.equal(mod.pasti.find((p) => p.slot === 'pranzo').voci[0].grammi, 100);
});

test('F2: chiudiDivario propone frutto e pane che coprono il divario; nulla se si è dentro o dopo le 22 senza dolce', () => {
  const v = vistaGiorno(cat, {}, '2026-12-01');
  const s = chiudiDivario(cat, v, { ora: 15 });
  assert.ok(s.mancanoKcal > 30);
  assert.equal(s.mancanoKcal, Math.round(v.obiettivi.kcal[0] - v.totali.proiezione.kcal));
  assert.deepEqual(s.aggiunte.map((a) => a.id.split('-')[0]), ['frutto', 'pane']);
  const pane = s.aggiunte.find((a) => a.id === 'pane');
  assert.equal(pane.voci[0].grammi % 5, 0);
  assert.ok(Math.abs(pane.kcal - s.mancanoKcal) <= 12);
  assert.equal(chiudiDivario(cat, vistaGiorno(cat, { '2026-12-01': { scelte: { dolce: null } } }, '2026-12-01'), { ora: 22 }), null);
  const dentro = vistaGiorno(cat, {}, '2026-12-01', { aggiustamentoKcal: -120 });
  assert.equal(chiudiDivario(cat, dentro, { ora: 12 }), null);
});

test('F2: se mancano proteine propone yogurt greco', () => {
  const v = vistaGiorno(cat, {}, '2026-12-01');
  const finto = { ...v, obiettivi: { ...v.obiettivi, proteine: [v.totali.proiezione.proteine + 20, 300] } };
  const s = chiudiDivario(cat, finto, { ora: 12 });
  assert.ok(s.mancanoProteine >= 19);
  assert.ok(s.aggiunte.some((a) => a.id === 'yogurt'));
});

test('F4: fasciaPiatto e valutaPiatto (OFF e ON)', () => {
  assert.deepEqual(fasciaPiatto(cat, 'OFF', 'pranzo').kcal, [600, 650]);
  assert.deepEqual(fasciaPiatto(cat, 'ON', 'pranzo').kcal, [705, 755]);
  const cenaON = fasciaPiatto(cat, 'ON', 'cena').kcal;
  assert.ok(cenaON[0] > 660 && cenaON[0] < 680, `cena ON ${cenaON}`);
  assert.equal(valutaPiatto(cat, 'OFF', 'pranzo', { kcal: 630, proteine: 45 }).complessivo, 'ok');
  assert.equal(valutaPiatto(cat, 'OFF', 'pranzo', { kcal: 800, proteine: 45 }).kcal, 'sopra');
  assert.equal(valutaPiatto(cat, 'OFF', 'cena', { kcal: 500, proteine: 20 }).proteine, 'sotto');
});

test('F10: preset fuori casa usano valori del piano; la stima libera richiede le kcal', () => {
  const pizza = extraFuoriCasa('pizza', null, { id: 'p1' });
  const [v] = calcolaVoci(cat.alimenti, pizza.voci);
  assert.ok(Math.abs(v.nutrienti.kcal - 900) < 5, `pizza ${v.nutrienti.kcal}`);
  const spritz = extraFuoriCasa('spritz', null, { id: 's1' });
  assert.equal(calcolaVoci(cat.alimenti, spritz.voci)[0].nutrienti.kcal, 150);
  assert.throws(() => extraFuoriCasa('libera', {}), /kcal/);
  const libera = extraFuoriCasa('libera', { kcal: '420,5', proteine: 30 }, { id: 'l1' });
  assert.equal(libera.voci[0].diretto.kcal, 420.5);
  assert.equal(libera.preset, 'libera');
  assert.throws(() => extraFuoriCasa('boh'), /Preset/);
});

test('F10: un extra diretto entra nei totali della vista e sopravvive a conExtra', () => {
  const diario = conExtra({}, LUN, [extraFuoriCasa('libera', { kcal: 500, proteine: 25 }, { id: 'l1' })]);
  const v = vistaGiorno(cat, diario, LUN);
  const base = vistaGiorno(cat, {}, LUN);
  assert.equal(Math.round(v.totali.proiezione.kcal - base.totali.proiezione.kcal), 500);
  assert.equal(Math.round(v.totali.mangiato.proteine), 25);
  assert.equal(v.extra[0].origine, 'fuori-casa');
});

test('F3: cena ON scalata sostituisce il pane con la scalatura della tabella A e alza le kcal', () => {
  const piano = vociPasto(cat, 'menu-lun-cena-a', { tipo: 'ON', pasto: 'cena' });
  const scalata = vociPasto(cat, 'menu-lun-cena-a', { tipo: 'ON', pasto: 'cena', cenaON: 'scalata' });
  assert.ok(piano.some((v) => v.aggiuntaON));
  assert.ok(!scalata.some((v) => v.aggiuntaON));
  const off = vociPasto(cat, 'menu-lun-cena-a', { tipo: 'OFF', pasto: 'cena' });
  assert.deepEqual(vociPasto(cat, 'menu-lun-cena-a', { tipo: 'OFF', pasto: 'cena', cenaON: 'scalata' }), off);
  const e = effettoCenaON(cat);
  assert.equal(e.piano.combinazioni, 28);
  assert.ok(e.scalata.kcalMedie > e.piano.kcalMedie);
  assert.ok(e.scalata.sotto <= e.piano.sotto);
});
