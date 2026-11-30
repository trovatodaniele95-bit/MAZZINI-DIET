// Pacchetto C: copia giorno, stato di più pasti, prossimo pasto, grammi persi, soglia ±5 %, acqua, promemoria.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from '../integrazione/aiuti.js';
import {
  vistaGiorno, conStatoPasto, conStatoTutti, conVociPasto, conScelta, conExtra, copiaGiorno, giornoHaDati, prossimoPasto, vociPerse, statoKcalConSoglia,
} from '../../app/oggi/diario.js';
import { acquaDelGiorno, conAcqua, obiettivoAcqua, formattaAcqua, MAX_ACQUA_ML } from '../../app/oggi/acqua.js';
import { promemoriaOggi, rimandaPromemoriOggi } from '../../app/oggi/promemoria.js';
import { opzioniVista } from '../../app/oggi/opzioni.js';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';

const cat = catalogoReale();
const LUN = '2026-11-30';
const MAR = '2026-12-01';

test('U2: conStatoTutti segna più pasti in un colpo e prossimoPasto avanza', () => {
  let d = {};
  let v = vistaGiorno(cat, d, LUN);
  assert.equal(prossimoPasto(v).slot, 'colazione');
  d = conStatoPasto(d, LUN, 'colazione', 'mangiato');
  d = conStatoPasto(d, LUN, 'shakeLeggero', 'saltato');
  assert.equal(prossimoPasto(vistaGiorno(cat, d, LUN)).slot, 'pranzo');
  const previsti = vistaGiorno(cat, d, LUN).pasti.filter((p) => p.stato === 'previsto').map((p) => p.slot);
  const tutto = conStatoTutti(d, LUN, previsti, 'mangiato');
  v = vistaGiorno(cat, tutto, LUN);
  assert.equal(prossimoPasto(v), null);
  assert.equal(v.pasti.filter((p) => p.stato === 'mangiato').length, v.pasti.length - 1); // lo shake leggero resta saltato
  assert.equal(d[LUN].pasti.pranzo, undefined, 'non muta l\'input');
});

test('U6: vociPerse trova i pasti modificati che un cambio di scelta riporta al piano', () => {
  const d = conVociPasto({}, LUN, 'pranzo', [{ alimentoId: 'pasta-semola', grammi: 130, ruolo: 'A' }]);
  const prima = vistaGiorno(cat, d, LUN);
  const dopo = vistaGiorno(cat, conScelta(d, LUN, { tipo: 'ON' }, { tipo: prima.tipo }), LUN);
  assert.deepEqual(vociPerse(prima, dopo).map((p) => p.slot), ['pranzo']);
  const stesso = vistaGiorno(cat, conScelta(d, LUN, { dolce: 'skyr-frutti-bosco' }), LUN);
  assert.deepEqual(vociPerse(prima, stesso), []);
});

test('U6: conScelta con il tipo effettivo (ON abituale) cancella le voci quando si passa a OFF', () => {
  const ab = [true, false, false, false, false, false, false];
  const d = conVociPasto({}, LUN, 'pranzo', [{ alimentoId: 'pasta-semola', grammi: 130, ruolo: 'A' }]);
  const v = vistaGiorno(cat, d, LUN, { giorniOnAbituali: ab });
  assert.equal(v.tipo, 'ON');
  const d2 = conScelta(d, LUN, { tipo: 'OFF' }, { tipo: v.tipo });
  assert.equal(vistaGiorno(cat, d2, LUN, { giorniOnAbituali: ab }).pasti.find((p) => p.slot === 'pranzo').modificato, false);
});

test('F9: copiaGiorno duplica tipo, pizza, scelte, grammi ed extra, e riporta i pasti a "previsto"', () => {
  let d = conScelta({}, LUN, { tipo: 'ON', pranzo: 'menu-lun-pranzo-b', dolce: 'skyr-frutti-bosco' });
  d = conVociPasto(d, LUN, 'cena', [{ alimentoId: 'pane-integrale', grammi: 100, ruolo: 'A' }]);
  d = conStatoPasto(d, LUN, 'cena', 'mangiato');
  d = conStatoPasto(d, LUN, 'colazione', 'mangiato');
  d = conExtra(d, LUN, [{ id: 'x1', nome: 'Mela', voci: [{ alimentoId: 'mela', grammi: 150 }] }]);
  const prima = structuredClone(d);
  const c = copiaGiorno(d, LUN, MAR);
  assert.deepEqual(d, prima, 'non muta');
  assert.equal(c[MAR].tipo, 'ON');
  assert.equal(c[MAR].scelte.pranzo, 'menu-lun-pranzo-b');
  assert.deepEqual(c[MAR].pasti.cena.voci, d[LUN].pasti.cena.voci);
  assert.equal(c[MAR].pasti.cena.stato, undefined);
  assert.equal(c[MAR].pasti.colazione, undefined);
  assert.equal(c[MAR].extra.length, 1);
  assert.notEqual(c[MAR].extra[0].id, 'x1');
  assert.equal(vistaGiorno(cat, c, MAR).pasti.every((p) => p.stato === 'previsto'), true);
  c[MAR].extra[0].voci[0].grammi = 1;
  assert.equal(d[LUN].extra[0].voci[0].grammi, 150, 'copia profonda');
});

test('F9: copiaGiorno da un giorno vuoto o su sé stesso non cambia nulla; giornoHaDati', () => {
  const d = { [LUN]: { tipo: 'ON' } };
  assert.equal(copiaGiorno(d, MAR, LUN), d);
  assert.equal(copiaGiorno(d, LUN, LUN), d);
  assert.equal(giornoHaDati(d, LUN), true);
  assert.equal(giornoHaDati(d, MAR), false);
  assert.equal(giornoHaDati({ [MAR]: {} }, MAR), false);
});

test('U27: statoKcalConSoglia mostra "sotto/sopra" solo oltre ±5 %', () => {
  const ob = [2250, 2350];
  assert.equal(statoKcalConSoglia(2198, ob), 'vicino'); // 52 kcal sotto: non è ambra
  assert.equal(statoKcalConSoglia(2300, ob), 'ok');
  assert.equal(statoKcalConSoglia(2100, ob), 'sotto');
  assert.equal(statoKcalConSoglia(2500, ob), 'sopra');
  assert.equal(statoKcalConSoglia(2410, ob), 'vicino');
});

test('F20: opzioniVista somma il mantenimento all\'obiettivo e legge piano, abituali e cena ON', () => {
  const store = creaStore({ backend: backendMemoria() });
  store.scrivi('impostazioni', { aggiustamentoKcal: 150, cenaON: 'scalata' });
  store.scrivi('mantenimento', { inizio: LUN, fino: '2026-12-06', kcal: 300 });
  store.scrivi('giorniOnAbituali', [true]);
  const op = opzioniVista(store, MAR);
  assert.equal(op.aggiustamentoKcal, 150); assert.equal(op.kcalObiettivoExtra, 300);
  assert.equal(op.cenaON, 'scalata'); assert.equal(op.giorniOnAbituali.length, 7); assert.equal(op.aggiustaPorzioni, true);
  assert.equal(opzioniVista(store, '2026-12-20').kcalObiettivoExtra, 0);
  const v = vistaGiorno(cat, {}, MAR, op);
  const base = vistaGiorno(cat, {}, MAR);
  assert.deepEqual(v.obiettivi.kcal, [base.obiettivi.kcal[0] + 450, base.obiettivi.kcal[1] + 450]);
  const vuoto = opzioniVista(creaStore({ backend: backendMemoria() }), MAR);
  assert.equal(vuoto.aggiustamentoKcal, 0); assert.equal(vuoto.cenaON, 'piano');
});

test('F15: acqua — somma, tetto, rimozione a zero, obiettivi OFF/ON', () => {
  let a = {};
  a = conAcqua(a, LUN, 250); a = conAcqua(a, LUN, 500);
  assert.equal(acquaDelGiorno(a, LUN), 750);
  assert.equal(acquaDelGiorno(a, MAR), 0);
  assert.deepEqual(conAcqua(a, LUN, -2000), {});
  assert.equal(acquaDelGiorno(conAcqua(a, LUN, 99999), LUN), MAX_ACQUA_ML);
  assert.equal(acquaDelGiorno({ [LUN]: 'x' }, LUN), 0);
  assert.equal(obiettivoAcqua('OFF'), 2500); assert.equal(obiettivoAcqua('ON'), 3000);
  assert.equal(formattaAcqua(750), '750 ml'); assert.equal(formattaAcqua(1500), '1,5 L'); assert.equal(formattaAcqua(2500), '2,5 L'); assert.equal(formattaAcqua(2000), '2 L');
  assert.deepEqual(a, { [LUN]: 750 });
});

test('F18: promemoriaOggi — peso, vita il lunedì, backup, spesa, ieri, rimandi', () => {
  const misure = { giorni: { '2026-11-25': { peso: 80 } } };
  const base = { oggi: LUN, misure, backup: { serve: true, giorni: null, ultimo: null }, spesa: {}, ieri: { mangiati: 2, previsti: 3 }, mantenimento: null };
  const ids = promemoriaOggi(base).map((p) => p.id);
  assert.deepEqual(ids, ['peso', 'vita', 'backup', 'spesa', 'ieri']);
  assert.match(promemoriaOggi(base).find((p) => p.id === 'backup').testo, /mai fatto/);
  assert.deepEqual(promemoriaOggi({ ...base, misure: { giorni: { [LUN]: { peso: 80, vita: 90 } } }, backup: { serve: false }, ieri: { mangiati: 0, previsti: 7 }, spesa: { selezione: { pasti: [{}] } } }), []);
  const rim = rimandaPromemoriOggi({}, 'backup', '2026-12-03');
  assert.ok(!promemoriaOggi({ ...base, rimandati: rim }).some((p) => p.id === 'backup'));
  assert.ok(promemoriaOggi({ ...base, oggi: '2026-12-04', rimandati: rim }).some((p) => p.id === 'backup'));
  assert.deepEqual(promemoriaOggi({ oggi: MAR }), []); // nessun dato: nessun rumore al primo avvio (martedì)
  assert.equal(promemoriaOggi({ oggi: '2026-12-02', misure: {}, backup: { serve: false, giorni: 3, ultimo: 'x' } }).length, 0);
});

test('F18: il backup vecchio compare con i giorni; il mantenimento dovuto dopo 8 settimane', () => {
  const p = promemoriaOggi({ oggi: MAR, backup: { serve: true, giorni: 20, ultimo: '2026-11-11T10:00:00Z' } });
  assert.match(p[0].testo, /20 giorni fa/);
  const m = promemoriaOggi({ oggi: MAR, dataInizioPiano: '2026-09-01', mantenimento: null });
  assert.ok(m.some((x) => x.id === 'mantenimento'));
});

test('F10: conExtra conserva preset e voci dirette; i pasti saltati non contano nella proiezione', () => {
  let d = conExtra({}, LUN, [{ id: 'f1', nome: 'Spritz', preset: 'spritz', origine: 'fuori-casa', voci: [{ diretto: { kcal: 150 }, nome: 'Spritz', grammi: 0 }] }]);
  assert.equal(d[LUN].extra[0].preset, 'spritz');
  d = conStatoPasto(d, LUN, 'cena', 'saltato');
  const v = vistaGiorno(cat, d, LUN);
  const senza = vistaGiorno(cat, conStatoPasto({}, LUN, 'cena', 'saltato'), LUN);
  assert.equal(Math.round(v.totali.proiezione.kcal - senza.totali.proiezione.kcal), 150);
});
