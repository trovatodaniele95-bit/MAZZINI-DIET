import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoProva } from '../aiuti/fixture.js';
import {
  creaPacchetto, validaPacchetto, codifica, decodifica, leggiTestoPacchetto, linkPacchetto,
  differenze, applicaPacchetto, cosaSiMangia, CHIAVI_VIETATE,
} from '../../app/spesa/condivisione.js';

const cat = catalogoProva();
const dati = {
  persone: [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false, fattore: 1.2 }],
  spesa: {
    selezione: {
      pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'prova-pasta-pollo' }, { giorno: 'lun', pasto: 'cena', ricettaId: 'prova-salmone-patate' }],
      tipi: { lun: 'ON' }, persone: ['daniele', 'papa'], includiFissi: true, includiDolce: false, dolceId: 'crema-proteica',
    },
    spuntati: ['x'], vociManuali: [{ id: 'm-1', testo: 'Detersivo', reparto: 'altro' }], ricorrenti: [{ id: 'r-1', testo: 'Latte' }],
  },
  pianoSettimana: { '2026-11-29': { pranzo: 'a', cena: 'b', tipo: 'ON', pizza: false }, '2026-12-01': { pranzo: 'prova-ceci-pasta', cena: null, tipo: 'OFF', pizza: true } },
  misure: { '2026-11-01': { peso: 70 } }, diario: { x: 1 }, profilo: { nome: 'Daniele' },
};

test('F19: il pacchetto non contiene dati personali', () => {
  const p = creaPacchetto(dati, { oggi: '2026-11-30' });
  const testo = JSON.stringify(p);
  for (const k of CHIAVI_VIETATE) assert.ok(!testo.includes(`"${k}"`), k);
  assert.ok(!testo.includes('70') && !testo.includes('spuntati'));
  assert.deepEqual(Object.keys(p.pianoSettimana), ['2026-12-01']); // solo da oggi in poi
  assert.equal(p.vociManuali[0].reparto, undefined);
  assert.equal(p.persone[0].fattore, 1);
  assert.equal(p.persone[1].fattore, 1.2);
});

test('F19: codifica e decodifica sono inverse e il codice è breve e adatto a un URL', async () => {
  const p = creaPacchetto(dati, { oggi: '2026-11-30' });
  const codice = await codifica(p);
  assert.match(codice, /^[zj][A-Za-z0-9_-]+$/);
  assert.ok(codice.length < 1500);
  assert.deepEqual(await decodifica(codice), p);
  const via = await leggiTestoPacchetto(linkPacchetto('https://esempio.it/app/', codice));
  assert.deepEqual(via, p);
  assert.deepEqual(await leggiTestoPacchetto(JSON.stringify(p)), p);
  await assert.rejects(() => decodifica('zNONVALIDO!!'), /non è leggibile/);
  await assert.rejects(() => decodifica(''), /non è leggibile/);
});

test('F19: validaPacchetto rifiuta il non valido e ripulisce il resto', () => {
  assert.equal(validaPacchetto(null).ok, false);
  assert.equal(validaPacchetto({ tipo: 'altro', v: 1 }).ok, false);
  assert.equal(validaPacchetto({ tipo: 'mazzini-settimana', v: 99 }).ok, false);
  assert.equal(validaPacchetto({ tipo: 'mazzini-settimana', v: 1 }).ok, false); // vuoto
  const sporco = {
    ...creaPacchetto(dati, { oggi: '2026-11-30' }), diario: { a: 1 }, misure: {}, profilo: { nome: 'X' },
    selezione: { pasti: [{ giorno: 'xxx', pasto: 'pranzo', ricettaId: 'r' }, { giorno: 'mar', pasto: 'cena', ricettaId: 'prova-merluzzo-pane' }], tipi: { mar: 'forse' }, persone: ['daniele', '../x'] },
  };
  const r = validaPacchetto(sporco);
  assert.equal(r.ok, true);
  assert.deepEqual(r.pacchetto.selezione.pasti, [{ giorno: 'mar', pasto: 'cena', ricettaId: 'prova-merluzzo-pane' }]);
  assert.deepEqual(r.pacchetto.selezione.tipi, {});
  assert.deepEqual(r.pacchetto.selezione.persone, ['daniele']);
  assert.ok(!('diario' in r.pacchetto) && !('misure' in r.pacchetto) && !('profilo' in r.pacchetto));
});

test('F19: differenze e applicaPacchetto (selezione sostituita, voci unite, principale locale)', () => {
  const pacchetto = creaPacchetto(dati, { oggi: '2026-11-30' });
  const locale = {
    persone: [{ id: 'papa', nome: 'Papà', principale: true }, { id: 'zia', nome: 'Zia', principale: false }],
    spesa: { selezione: { pasti: [{ giorno: 'dom', pasto: 'pranzo', ricettaId: 'r' }], tipi: {}, persone: ['papa'], includiFissi: false }, spuntati: ['a'], vociManuali: [{ id: 'm-9', testo: 'detersivo' }], ricorrenti: [] },
    pianoSettimana: { '2026-12-05': { pranzo: null, cena: null, tipo: 'OFF', pizza: false } },
  };
  const copia = structuredClone(locale);
  const righe = differenze(locale, pacchetto);
  assert.ok(righe.some((r) => /selezione dei pasti viene sostituita/.test(r)));
  assert.ok(righe.some((r) => /Persone aggiunte: Daniele/.test(r)));
  assert.ok(righe.some((r) => /Persone aggiornate.*Papà/.test(r)));
  assert.ok(!righe.some((r) => /Voci a mano aggiunte/.test(r))); // "detersivo" già presente (senza distinguere maiuscole)
  const out = applicaPacchetto(locale, pacchetto);
  assert.deepEqual(locale, copia);
  assert.equal(out.persone.filter((p) => p.principale).length, 1);
  assert.equal(out.persone.find((p) => p.principale).id, 'papa');
  assert.equal(out.persone.find((p) => p.id === 'papa').fattore, 1.2);
  assert.ok(out.persone.some((p) => p.id === 'daniele' && !p.principale));
  assert.equal(out.spesa.selezione.pasti.length, 2);
  // Il pacchetto di Daniele aveva papà come persona scelta: ora è un ospite su ognuno dei 2 pasti; la principale locale è papà.
  assert.deepEqual(out.spesa.selezione.persone, ['papa']);
  assert.deepEqual(out.spesa.selezione.pasti.map((x) => x.ospiti), [1, 1]);
  assert.ok(righe.some((r) => /Ospiti sui pasti: 2 porzioni in più/.test(r)));
  assert.deepEqual(out.spesa.spuntati, []);
  assert.equal(out.spesa.vociManuali.length, 1);
  assert.deepEqual(out.spesa.ricorrenti.map((m) => m.testo), ['Latte']);
  assert.deepEqual(Object.keys(out.pianoSettimana).sort(), ['2026-12-01', '2026-12-05']);
});

test('F19: cosaSiMangia mostra solo nomi di ricette', () => {
  const p = creaPacchetto({ ...dati, pianoSettimana: {} }, { oggi: '2026-11-30' });
  const r = cosaSiMangia(cat, p);
  assert.equal(r.length, 1);
  assert.equal(r[0].etichetta, 'lun');
  assert.equal(r[0].tipo, 'ON');
  assert.equal(typeof r[0].pranzo, 'string');
  const conPiano = cosaSiMangia(cat, creaPacchetto(dati, { oggi: '2026-11-30' }));
  assert.equal(conPiano[0].etichetta, '2026-12-01');
});
