import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import { vistaGiorno } from '../../app/oggi/diario.js';
import { intervalloScarico, consumiDaDiario, scaricaDispensa } from '../../app/spesa/dispensa.js';
import { dateScorciatoia, tipoPrevisto, selezioneDaDate, pastiDaSettimana } from '../../app/spesa/selezione.js';

const cat = catalogoProva();

test('F13b: intervallo di scarico = dal giorno dopo l\'ultimo scarico fino a ieri', () => {
  assert.deepEqual(intervalloScarico('2026-11-30'), { dal: '2026-11-23', al: '2026-11-29' });
  assert.deepEqual(intervalloScarico('2026-11-30', '2026-11-26'), { dal: '2026-11-27', al: '2026-11-29' });
  assert.equal(intervalloScarico('2026-11-30', '2026-11-29'), null);
  assert.equal(intervalloScarico('2026-11-30', '2026-11-30'), null);
  assert.deepEqual(intervalloScarico('2026-11-30', '2026-01-01'), { dal: '2026-11-16', al: '2026-11-29' }); // al massimo 14 giorni
});

test('F13b: i consumi contano solo pasti mangiati (con voci modificate) ed extra', () => {
  const data = '2026-11-23'; // lunedì
  const vista = vistaGiorno(cat, {}, data);
  const pranzo = vista.pasti.find((p) => p.slot === 'pranzo');
  const diario = {
    [data]: {
      pasti: { pranzo: { stato: 'mangiato' }, cena: { stato: 'saltato' } },
      extra: [{ id: 'x1', nome: 'Spuntino', voci: [{ alimentoId: pranzo.voci[0].alimentoId, grammi: 40 }] }],
    },
    '2026-11-24': { pasti: { pranzo: { stato: 'previsto' } } },
  };
  const c = consumiDaDiario(cat, diario, '2026-11-23', '2026-11-29');
  const g = (id) => c.find((x) => x.alimentoId === id)?.grammi ?? 0;
  const voce0 = pranzo.voci[0];
  assert.equal(g(voce0.alimentoId), voce0.grammi + 40 + (pranzo.voci.slice(1).filter((v) => v.alimentoId === voce0.alimentoId).reduce((t, v) => t + v.grammi, 0)));
  const totale = c.reduce((t, x) => t + x.grammi, 0);
  const attesoPranzo = pranzo.voci.filter((v) => !v.qb).reduce((t, v) => t + v.grammi, 0);
  assert.ok(Math.abs(totale - (attesoPranzo + 40)) < 0.5);
  assert.deepEqual(consumiDaDiario(cat, diario, '2026-11-24', '2026-11-29'), []);
});

test('F13b: scaricaDispensa sottrae senza scendere sotto zero e non muta l\'input', () => {
  const disp = [{ alimentoId: 'a', grammi: 500 }, { alimentoId: 'b', grammi: 100 }, { alimentoId: 'c', grammi: 80 }];
  const copia = structuredClone(disp);
  const r = scaricaDispensa(disp, [{ alimentoId: 'a', grammi: 120 }, { alimentoId: 'b', grammi: 150 }, { alimentoId: 'z', grammi: 99 }]);
  assert.deepEqual(disp, copia);
  assert.deepEqual(r.dispensa, [{ alimentoId: 'a', grammi: 380 }, { alimentoId: 'b', grammi: 0 }, { alimentoId: 'c', grammi: 80 }]);
  assert.deepEqual(r.scalati, [
    { alimentoId: 'a', prima: 500, dopo: 380, grammi: 120 },
    { alimentoId: 'b', prima: 100, dopo: 0, grammi: 100 },
  ]);
});

test('U18: date delle scorciatoie (30/11/2026 è lunedì)', () => {
  assert.deepEqual(dateScorciatoia('2026-11-30', 'prossimi3'), ['2026-11-30', '2026-12-01', '2026-12-02']);
  assert.equal(dateScorciatoia('2026-11-30', 'domenica').length, 7);
  assert.equal(dateScorciatoia('2026-12-02', 'domenica').length, 5); // mercoledì → domenica
  assert.equal(dateScorciatoia('2026-12-06', 'domenica').length, 1);
  assert.equal(dateScorciatoia('2026-12-02', 'settimana').length, 7);
});

test('U18: il tipo previsto viene da diario, piano settimana, giorni ON abituali, altrimenti OFF', () => {
  const dati = {
    diario: { '2026-11-30': { tipo: 'ON' } },
    pianoSettimana: { '2026-12-01': { tipo: 'ON' }, '2026-11-30': { tipo: 'OFF' } },
    giorniOnAbituali: [false, false, true, false, false, false, false],
  };
  assert.equal(tipoPrevisto('2026-11-30', dati), 'ON'); // il diario prevale
  assert.equal(tipoPrevisto('2026-12-01', dati), 'ON');
  assert.equal(tipoPrevisto('2026-12-02', dati), 'ON'); // mercoledì abituale
  assert.equal(tipoPrevisto('2026-12-03', dati), 'OFF');
  assert.equal(tipoPrevisto('2026-12-03'), 'OFF');
});

test('U18: selezioneDaDate genera giorni interi col tipo di ciascuno', () => {
  const dati = { diario: { '2026-11-30': { tipo: 'ON' } } };
  const r = selezioneDaDate(cat, dateScorciatoia('2026-11-30', 'prossimi3'), (d) => tipoPrevisto(d, dati));
  assert.deepEqual(r.tipi, { lun: 'ON', mar: 'OFF', mer: 'OFF' });
  assert.equal(r.pasti.length, 6);
  assert.deepEqual(r.pasti.map((p) => p.giorno), ['lun', 'lun', 'mar', 'mar', 'mer', 'mer']);
});

test('F13a: finché Piano non è unito, pastiDaSettimana restituisce null', () => {
  assert.equal(pastiDaSettimana({}), null);
});
