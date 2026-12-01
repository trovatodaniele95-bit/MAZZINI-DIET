// Piano della settimana (F5, F6): contratto pastiPianificati e operazioni pure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from '../integrazione/aiuti.js';
import { vistaGiorno } from '../../app/oggi/diario.js';
import {
  pastiPianificati, conPianoGiorno, conPianoDaVista, alternaAB, applicaAbituali, giorniDellaSettimana,
  normalizzaAbituali, tipoAbituale, selezioneSpesaDaPiano, vocePiano,
} from '../../app/piano/settimana.js';

const cat = catalogoReale();
const LUN = '2026-11-30'; // lunedì
const MAR = '2026-12-01';

test('pastiPianificati: giorno non pianificato → OFF e opzione A del menù', () => {
  const p = pastiPianificati({}, cat.menu, LUN);
  assert.deepEqual(p, { tipo: 'OFF', pranzo: 'menu-lun-pranzo-a', cena: 'menu-lun-cena-a', pizza: false });
});

test('pastiPianificati: legge il piano; i null tornano all\'opzione A; la pizza usa i pasti del menù', () => {
  const piano = { [LUN]: { pranzo: 'menu-lun-pranzo-b', cena: null, tipo: 'ON', pizza: false }, [MAR]: { pranzo: null, cena: null, tipo: 'OFF', pizza: true } };
  assert.deepEqual(pastiPianificati(piano, cat.menu, LUN), { tipo: 'ON', pranzo: 'menu-lun-pranzo-b', cena: 'menu-lun-cena-a', pizza: false });
  assert.deepEqual(pastiPianificati(piano, cat.menu, MAR), { tipo: 'OFF', pranzo: cat.menu.pizza.pranzo, cena: cat.menu.pizza.cena, pizza: true });
});

test('F6: giorni ON abituali come tipo predefinito (solo se il piano non dice nulla)', () => {
  const ab = [true, false, false, false, true, false, false]; // lun e ven
  assert.equal(tipoAbituale(ab, LUN), 'ON');
  assert.equal(tipoAbituale(ab, MAR), 'OFF');
  assert.equal(pastiPianificati({}, cat.menu, LUN, { giorniOnAbituali: ab }).tipo, 'ON');
  assert.equal(pastiPianificati({ [LUN]: { tipo: 'OFF' } }, cat.menu, LUN, { giorniOnAbituali: ab }).tipo, 'OFF');
  assert.deepEqual(normalizzaAbituali(null), [false, false, false, false, false, false, false]);
  assert.deepEqual(normalizzaAbituali([1, true, 'x']), [false, true, false, false, false, false, false]);
});

test('F6: vistaGiorno usa i giorni ON abituali, ma la scelta nel diario vince', () => {
  const ab = [true, false, false, false, false, false, false];
  const v = vistaGiorno(cat, {}, LUN, { giorniOnAbituali: ab });
  assert.equal(v.tipo, 'ON'); assert.equal(v.origineTipo, 'abituale');
  assert.equal(vistaGiorno(cat, { [LUN]: { tipo: 'OFF' } }, LUN, { giorniOnAbituali: ab }).tipo, 'OFF');
  assert.equal(vistaGiorno(cat, {}, MAR, { giorniOnAbituali: ab }).tipo, 'OFF');
});

test('F5: precedenza diario > piano > predefinito in vistaGiorno', () => {
  const piano = { [LUN]: { pranzo: 'menu-lun-pranzo-b', cena: 'menu-lun-cena-b', tipo: 'ON', pizza: false } };
  const dalPiano = vistaGiorno(cat, {}, LUN, { pianoSettimana: piano });
  assert.equal(dalPiano.tipo, 'ON'); assert.equal(dalPiano.origineTipo, 'piano');
  assert.equal(dalPiano.scelte.pranzo, 'menu-lun-pranzo-b');
  const diario = { [LUN]: { tipo: 'OFF', scelte: { pranzo: 'menu-lun-pranzo-a' } } };
  const v = vistaGiorno(cat, diario, LUN, { pianoSettimana: piano });
  assert.equal(v.tipo, 'OFF'); assert.equal(v.scelte.pranzo, 'menu-lun-pranzo-a'); assert.equal(v.scelte.cena, 'menu-lun-cena-b');
  const pizza = vistaGiorno(cat, {}, LUN, { pianoSettimana: { [LUN]: { tipo: 'OFF', pizza: true } } });
  assert.equal(pizza.pizza, true);
  assert.equal(vistaGiorno(cat, { [LUN]: { pizza: false } }, LUN, { pianoSettimana: { [LUN]: { pizza: true } } }).pizza, false);
});

test('conPianoGiorno e conPianoDaVista non mutano l\'input e normalizzano', () => {
  const p0 = { [LUN]: { pranzo: 'x', cena: null, tipo: 'ON', pizza: false } };
  const copia = structuredClone(p0);
  const p1 = conPianoGiorno(p0, LUN, { pizza: true });
  assert.deepEqual(p0, copia);
  assert.deepEqual(p1[LUN], { pranzo: 'x', cena: null, tipo: 'ON', pizza: true });
  assert.deepEqual(conPianoGiorno({}, MAR, { tipo: 'ON' })[MAR], { pranzo: null, cena: null, tipo: 'ON', pizza: false });
  assert.deepEqual(conPianoGiorno(p0, 'non-una-data', { tipo: 'ON' }), p0);
  const v = vistaGiorno(cat, { [MAR]: { tipo: 'ON', scelte: { cena: 'menu-mar-cena-b' } } }, MAR);
  assert.deepEqual(conPianoDaVista({}, v)[MAR], { pranzo: 'menu-mar-pranzo-a', cena: 'menu-mar-cena-b', tipo: 'ON', pizza: false });
});

test('giorniDellaSettimana: 7 date da lunedì', () => {
  const g = giorniDellaSettimana(LUN);
  assert.equal(g.length, 7); assert.equal(g[0], LUN); assert.equal(g[6], '2026-12-06');
});

test('alternaAB scambia A↔B nei 7 giorni, due volte torna come prima, la pizza resta', () => {
  const piano = { [MAR]: { tipo: 'OFF', pizza: true, pranzo: null, cena: null } };
  const una = alternaAB(piano, cat.menu, LUN);
  assert.equal(una[LUN].pranzo, 'menu-lun-pranzo-b'); assert.equal(una[LUN].cena, 'menu-lun-cena-b');
  assert.equal(una[MAR].pizza, true);
  const due = alternaAB(una, cat.menu, LUN);
  assert.equal(due[LUN].pranzo, 'menu-lun-pranzo-a'); assert.equal(due[LUN].cena, 'menu-lun-cena-a');
  assert.equal(Object.keys(una).length, 7);
});

test('applicaAbituali scrive il tipo di ogni giorno senza perdere le scelte', () => {
  const ab = [true, false, true, false, false, false, false];
  const piano = applicaAbituali({ [LUN]: { pranzo: 'menu-lun-pranzo-b', cena: null, tipo: 'OFF', pizza: false } }, cat.menu, LUN, ab);
  assert.equal(piano[LUN].tipo, 'ON'); assert.equal(piano['2026-12-02'].tipo, 'ON'); assert.equal(piano[MAR].tipo, 'OFF');
  assert.equal(piano[LUN].pranzo, 'menu-lun-pranzo-b');
});

test('selezioneSpesaDaPiano: forma di spesa.selezione con i tipi per giorno', () => {
  const piano = { [LUN]: { pranzo: 'menu-lun-pranzo-b', cena: null, tipo: 'ON', pizza: false }, [MAR]: { tipo: 'OFF', pizza: true, pranzo: null, cena: null } };
  const s = selezioneSpesaDaPiano(piano, cat.menu, [LUN, MAR]);
  assert.deepEqual(s.tipi, { lun: 'ON', mar: 'OFF' });
  assert.deepEqual(s.pasti[0], { giorno: 'lun', pasto: 'pranzo', ricettaId: 'menu-lun-pranzo-b' });
  assert.deepEqual(s.pasti[1], { giorno: 'lun', pasto: 'cena', ricettaId: 'menu-lun-cena-a' });
  assert.deepEqual(s.pasti[2], { giorno: 'mar', pasto: 'pranzo', ricettaId: cat.menu.pizza.pranzo });
  assert.equal(s.pasti.length, 4);
  assert.equal(vocePiano({}, LUN), null);
});

test('contatore ospiti: la cena precompila il dolce finché il dolce la segue, poi il dolce resta modificabile', async () => {
  const { conOspitiDalContatore, conOspitiProgrammati, ospitiProgrammati } = await import('../../app/piano/settimana.js');
  const D = '2026-12-02';
  let p = conOspitiDalContatore({}, D, 'cena', 2);
  assert.equal(ospitiProgrammati(p, D, 'cena'), 2);
  assert.equal(ospitiProgrammati(p, D, 'dolce'), 2);
  p = conOspitiDalContatore(p, D, 'cena', 3);
  assert.equal(ospitiProgrammati(p, D, 'dolce'), 3);
  p = conOspitiProgrammati(p, D, 'dolce', 1); // modifica a mano
  p = conOspitiDalContatore(p, D, 'cena', 4);
  assert.equal(ospitiProgrammati(p, D, 'dolce'), 1, 'un dolce cambiato a mano non segue più la cena');
  assert.equal(ospitiProgrammati(conOspitiDalContatore(p, D, 'pranzo', 2), D, 'dolce'), 1, 'il pranzo non tocca il dolce');
});
