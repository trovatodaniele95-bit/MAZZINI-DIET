// Settimana (S1): giorni programmabili, precedenza diario > piano, ospiti programmati, fuori casa, copia e "ripeti la settimana scorsa".
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from '../integrazione/aiuti.js';
import { vistaGiorno } from '../../app/oggi/diario.js';
import { opzioniVista } from '../../app/oggi/opzioni.js';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';
import { vocePiano, conPianoGiorno, conOspitiProgrammati, conFuoriCasa, ospitiProgrammati } from '../../app/piano/settimana.js';
import { giorniProgrammabili, cambiaGiorno, copiaDalGiorno, ripetiSettimanaScorsa, scelteDelGiorno } from '../../app/piano/programma.js';

const cat = catalogoReale();
const OGGI = '2026-12-01'; // martedì
const MER = '2026-12-02';
const nessuna = () => ({});
const dati = (piano = {}, diario = {}) => ({ catalogo: cat, diario, piano, opzioniDi: nessuna });

test('giorniProgrammabili: 14 giorni da oggi, oggi per primo', () => {
  const g = giorniProgrammabili(OGGI);
  assert.equal(g.length, 14);
  assert.equal(g[0], OGGI);
  assert.equal(g[13], '2026-12-14');
});

test('ospiti programmati: per data e slot, predefinito nessuno, limitati a 0–12, non mutano il piano', () => {
  const p0 = {};
  assert.equal(ospitiProgrammati(p0, MER, 'cena'), 0);
  const p1 = conOspitiProgrammati(p0, MER, 'cena', 2);
  assert.deepEqual(p0, {});
  assert.equal(ospitiProgrammati(p1, MER, 'cena'), 2);
  assert.equal(ospitiProgrammati(p1, MER, 'pranzo'), 0);
  assert.equal(ospitiProgrammati(p1, OGGI, 'cena'), 0);
  assert.equal(ospitiProgrammati(conOspitiProgrammati(p1, MER, 'cena', 99), MER, 'cena'), 12);
  assert.equal(ospitiProgrammati(conOspitiProgrammati(p1, MER, 'cena', -3), MER, 'cena'), 0);
  assert.equal(ospitiProgrammati(p1, MER, 'colazione'), 0, 'slot non ammesso');
  // Azzerati, il campo sparisce dal piano (formato compatibile).
  assert.equal('ospiti' in conOspitiProgrammati(p1, MER, 'cena', 0)[MER], false);
});

test('ospitiProgrammati legge anche dallo store (chiave pianoSettimana)', () => {
  const store = creaStore({ backend: backendMemoria() });
  assert.equal(ospitiProgrammati(store, MER, 'pranzo'), 0);
  store.scrivi('pianoSettimana', conOspitiProgrammati({}, MER, 'pranzo', 3));
  assert.equal(ospitiProgrammati(store, MER, 'pranzo'), 3);
});

test('i piani vecchi (senza ospiti né fuori casa) si leggono con i valori predefiniti', () => {
  const v = vocePiano({ [MER]: { pranzo: null, cena: null, tipo: 'ON', pizza: false } }, MER);
  assert.deepEqual(v.ospiti, { pranzo: 0, cena: 0, dolce: 0 });
  assert.deepEqual(v.fuori, []);
});

test('un pasto fuori casa non ha ospiti; fuori casa si toglie e non tocca il tipo del giorno', () => {
  let p = conOspitiProgrammati({}, MER, 'cena', 2);
  p = conFuoriCasa(p, MER, 'cena', true);
  assert.deepEqual(vocePiano(p, MER).fuori, ['cena']);
  assert.equal(ospitiProgrammati(p, MER, 'cena'), 0);
  assert.equal(vocePiano(p, MER).tipo, null, 'un giorno non pianificato resta senza tipo: vale l\'ON abituale');
  p = conFuoriCasa(p, MER, 'cena', false);
  assert.equal(ospitiProgrammati(p, MER, 'cena'), 2);
});

test('conPianoGiorno conserva ospiti e fuori casa quando si cambia altro', () => {
  let p = conOspitiProgrammati({}, MER, 'cena', 2);
  p = conFuoriCasa(p, MER, 'pranzo', true);
  p = conPianoGiorno(p, MER, { tipo: 'ON', pizza: false });
  assert.deepEqual(p[MER].ospiti, { cena: 2 });
  assert.deepEqual(p[MER].fuori, ['pranzo']);
  assert.equal(p[MER].tipo, 'ON');
});

test('precedenza: il diario di Oggi vince sul piano; un cambio dalla Settimana aggiorna entrambi e le viste coincidono', () => {
  const piano = conPianoGiorno({}, MER, { pranzo: 'menu-mer-pranzo-a', cena: 'menu-mer-cena-a', tipo: 'OFF' });
  const diario = { [MER]: { scelte: { pranzo: 'menu-mer-pranzo-b' } } };
  assert.equal(vistaGiorno(cat, diario, MER, { pianoSettimana: piano }).scelte.pranzo, 'menu-mer-pranzo-b');
  const r = cambiaGiorno(dati(piano, diario), MER, { pranzo: 'menu-mer-pranzo-a' }, { oggi: OGGI });
  assert.equal(r.piano[MER].pranzo, 'menu-mer-pranzo-a');
  assert.equal(r.diario[MER].scelte.pranzo, 'menu-mer-pranzo-a', 'scritto anche nel diario: Oggi mostra lo stesso piatto');
  const v = vistaGiorno(cat, r.diario, MER, { pianoSettimana: r.piano });
  assert.equal(v.scelte.pranzo, 'menu-mer-pranzo-a');
  // Senza scelte nel diario il diario non si tocca: la fonte è il piano.
  const solo = cambiaGiorno(dati({}, {}), MER, { tipo: 'ON' }, { oggi: OGGI });
  assert.deepEqual(solo.diario, {});
  assert.equal(vistaGiorno(cat, solo.diario, MER, { pianoSettimana: solo.piano }).tipo, 'ON');
});

test('i giorni passati non si modificano', () => {
  assert.equal(cambiaGiorno(dati(), '2026-11-30', { tipo: 'ON' }, { oggi: OGGI }), null);
  assert.equal(copiaDalGiorno(dati(), OGGI, '2026-11-30', { oggi: OGGI }), null);
});

test('cambio con grammi modificati: segnala i pasti che tornano al piano', () => {
  const diario = { [MER]: { pasti: { pranzo: { voci: [{ alimentoId: 'pasta-semola', grammi: 90 }], origine: 'manuale' } } } };
  const r = cambiaGiorno(dati({}, diario), MER, { pranzo: 'menu-mer-pranzo-b' }, { oggi: OGGI });
  assert.deepEqual(r.perse.map((p) => p.slot), ['pranzo']);
});

test('copia dal giorno: scelte e tipo (anche da un giorno passato), non gli ospiti del giorno di arrivo né i suoi pasti fuori casa', () => {
  const sorgente = '2026-11-28';
  const piano = conPianoGiorno({}, sorgente, { tipo: 'ON', pizza: false, pranzo: 'menu-sab-pranzo-b', dolce: null });
  let p = conOspitiProgrammati(piano, MER, 'cena', 2);
  p = conFuoriCasa(p, MER, 'pranzo', true);
  const r = copiaDalGiorno(dati(p), sorgente, MER, { oggi: OGGI });
  assert.equal(r.piano[MER].tipo, 'ON');
  assert.equal(r.piano[MER].pranzo, 'menu-sab-pranzo-b');
  assert.equal(r.piano[MER].dolce, null);
  assert.deepEqual(r.piano[MER].ospiti, { cena: 2 });
  assert.deepEqual(r.piano[MER].fuori, ['pranzo']);
  assert.deepEqual(scelteDelGiorno(dati(r.piano), MER).tipo, 'ON');
});

test('ripeti la settimana scorsa: i prossimi 7 giorni prendono le scelte di sette giorni prima, ospiti inclusi nel mantenimento', () => {
  const scorso = '2026-11-24';
  let piano = conPianoGiorno({}, scorso, { tipo: 'ON', pranzo: 'menu-mar-pranzo-b', pizza: false });
  piano = conOspitiProgrammati(piano, OGGI, 'cena', 1);
  const r = ripetiSettimanaScorsa(dati(piano), OGGI);
  assert.equal(r.piano[OGGI].tipo, 'ON');
  assert.equal(r.piano[OGGI].pranzo, 'menu-mar-pranzo-b');
  assert.deepEqual(r.piano[OGGI].ospiti, { cena: 1 }, 'gli ospiti già programmati restano');
  assert.ok(r.piano['2026-12-07'], 'copre fino a oggi+6');
  assert.equal(r.piano['2026-12-08'], undefined, 'non oltre');
  assert.equal(piano[OGGI].tipo, undefined, 'l\'input non è mutato');
});

test('Settimana e Oggi non divergono: opzioniVista legge lo stesso pianoSettimana', () => {
  const store = creaStore({ backend: backendMemoria() });
  store.scrivi('pianoSettimana', conPianoGiorno({}, MER, { tipo: 'ON' }));
  assert.equal(opzioniVista(store, MER).pianoSettimana[MER].tipo, 'ON');
  assert.equal(vistaGiorno(cat, {}, MER, opzioniVista(store, MER)).tipo, 'ON');
});
