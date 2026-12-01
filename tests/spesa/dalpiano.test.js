// Spesa dal piano (S1): giorni scelti → pasti, dolci e ospiti dal piano; pasto escluso o fuori casa; selezioni vecchie; pacchetto; "Cucina per N".
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from '../integrazione/aiuti.js';
import { generaSpesa, PERSONE_PREDEFINITE } from '../../app/spesa/genera.js';
import { riepilogoDalPiano, richiestaDalPiano, totaleOspitiRiepilogo, ospitiMassimiRiepilogo, ospitiMassimiSelezione, convertiSelezioneVecchia, chiaveEsclusione, eSelezioneDalPiano } from '../../app/spesa/dalpiano.js';
import { conPianoGiorno, conOspitiProgrammati, conFuoriCasa } from '../../app/piano/settimana.js';
import { creaPacchetto, validaPacchetto, applicaPacchetto, differenze } from '../../app/spesa/condivisione.js';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';
import { personeAttive } from '../../app/spesa/cucina-per.js';

const cat = catalogoReale();
const OGGI = '2026-12-01'; // martedì
const MER = '2026-12-02';
const GIO = '2026-12-03';
const principale = PERSONE_PREDEFINITE[0];
const dati = (pianoSettimana = {}, diario = {}) => ({ catalogo: cat, diario, pianoSettimana, opzioniDi: () => ({}) });
const lista = (riep, extra = {}) => {
  const r = richiestaDalPiano(riep);
  return generaSpesa(cat, { ...r, persone: [principale], includiFissi: false, ...extra });
};
const grammiTot = (l) => l.reparti.flatMap((r) => r.voci).reduce((t, v) => t + (v.grammiLordi ?? 0), 0);
const ospitiTot = (l) => l.reparti.flatMap((r) => r.voci).reduce((t, v) => t + (v.grammiOspiti ?? 0), 0);

test('giorni scelti → pranzo, cena e dolce dal piano (con precedenza di Oggi), tipo e ospiti del giorno', () => {
  const piano = conOspitiProgrammati(conPianoGiorno({}, MER, { tipo: 'ON', pranzo: 'menu-mer-pranzo-b', cena: 'menu-mer-cena-b', dolce: 'crema-proteica' }), MER, 'cena', 2);
  const riep = riepilogoDalPiano(dati(piano), [MER, OGGI]);
  assert.deepEqual(riep.map((g) => g.data), [OGGI, MER], 'ordinati per data');
  const g = riep[1];
  assert.equal(g.tipo, 'ON');
  assert.deepEqual(g.pasti.map((p) => [p.slot, p.ricettaId, p.ospiti, p.incluso]), [['pranzo', 'menu-mer-pranzo-b', 0, true], ['cena', 'menu-mer-cena-b', 2, true]]);
  assert.equal(g.dolce.dolceId, 'crema-proteica');
  assert.equal(g.dolce.persone, 1);
  assert.equal(totaleOspitiRiepilogo(riep), 2);
  assert.equal(ospitiMassimiRiepilogo(riep), 2);
  // Un diario con una scelta di Oggi vince sul piano.
  const conDiario = riepilogoDalPiano(dati(piano, { [MER]: { scelte: { pranzo: 'menu-mer-pranzo-a' } } }), [MER]);
  assert.equal(conDiario[0].pasti[0].ricettaId, 'menu-mer-pranzo-a');
});

test('la richiesta ha le date come chiavi dei giorni: lo stesso giorno della settimana due volte non si confonde', () => {
  const sett = '2026-12-08'; // martedì dopo
  const piano = conOspitiProgrammati({}, sett, 'pranzo', 3);
  const riep = riepilogoDalPiano(dati(piano), [OGGI, sett]);
  const r = richiestaDalPiano(riep);
  assert.deepEqual([...new Set(r.pasti.map((p) => p.giorno))], [OGGI, sett]);
  assert.deepEqual(r.pasti.filter((p) => p.ospiti).map((p) => [p.giorno, p.pasto, p.ospiti]), [[sett, 'pranzo', 3]]);
  const l = generaSpesa(cat, { ...r, persone: [principale] });
  assert.ok(ospitiTot(l) > 0);
});

test('ospiti: ogni ospite mangia una porzione uguale alla tua (la lista cresce di una porzione per ospite)', () => {
  const senza = lista(riepilogoDalPiano(dati(), [MER]));
  const con = lista(riepilogoDalPiano(dati(conOspitiProgrammati({}, MER, 'cena', 2)), [MER]));
  const soloCena = (ospiti) => {
    const riep = riepilogoDalPiano(dati(conOspitiProgrammati({}, MER, 'cena', ospiti)), [MER], [chiaveEsclusione(MER, 'pranzo'), chiaveEsclusione(MER, 'dolce')]);
    return lista(riep);
  };
  assert.ok(grammiTot(con) > grammiTot(senza));
  assert.ok(Math.abs(grammiTot(soloCena(2)) - 3 * grammiTot(soloCena(0))) < 5, 'tu + 2 ospiti = tre porzioni');
  assert.ok(ospitiTot(soloCena(2)) > 0 && ospitiTot(soloCena(0)) === 0);
});

test('dolce: le persone in più programmate contano come ospiti del dolce', () => {
  const piano = conOspitiProgrammati(conPianoGiorno({}, MER, { dolce: 'crema-proteica' }), MER, 'dolce', 2);
  const riep = riepilogoDalPiano(dati(piano), [MER]);
  assert.equal(riep[0].dolce.persone, 3);
  const r = richiestaDalPiano(riep);
  assert.deepEqual(r.dolci, [{ giorno: MER, dolceId: 'crema-proteica', persone: 3 }]);
});

test('pasto escluso: esce dalla lista ma resta nel piano; il dolce si esclude da solo', () => {
  const piano = conOspitiProgrammati({}, MER, 'cena', 2);
  const tutto = lista(riepilogoDalPiano(dati(piano), [MER]));
  const senzaCena = riepilogoDalPiano(dati(piano), [MER], [chiaveEsclusione(MER, 'cena')]);
  const cena = senzaCena[0].pasti.find((p) => p.slot === 'cena');
  assert.equal(cena.escluso, true);
  assert.equal(cena.incluso, false);
  const r = richiestaDalPiano(senzaCena);
  assert.deepEqual(r.pasti.map((p) => p.pasto), ['pranzo']);
  assert.equal(totaleOspitiRiepilogo(senzaCena), 0, 'gli ospiti del pasto escluso non contano');
  assert.ok(grammiTot(lista(senzaCena)) < grammiTot(tutto));
  assert.equal(piano[MER].ospiti.cena, 2, 'il piano non cambia');
  const senzaDolce = riepilogoDalPiano(dati(), [MER], [chiaveEsclusione(MER, 'dolce')]);
  assert.deepEqual(richiestaDalPiano(senzaDolce).dolci, []);
});

test('pasto fuori casa: non entra mai nella lista e non ha ospiti', () => {
  const piano = conFuoriCasa(conOspitiProgrammati({}, MER, 'cena', 2), MER, 'cena', true);
  const riep = riepilogoDalPiano(dati(piano), [MER]);
  const cena = riep[0].pasti.find((p) => p.slot === 'cena');
  assert.deepEqual([cena.fuori, cena.incluso, cena.ospiti], [true, false, 0]);
  assert.deepEqual(richiestaDalPiano(riep).pasti.map((p) => p.pasto), ['pranzo']);
});

test('piatto composto o con grammi modificati: la lista usa quei grammi', () => {
  const diario = { [MER]: { pasti: { cena: { voci: [{ alimentoId: 'pasta-semola', grammi: 500 }], origine: 'costruttore' } } } };
  const riep = riepilogoDalPiano(dati({}, diario), [MER], [chiaveEsclusione(MER, 'pranzo'), chiaveEsclusione(MER, 'dolce')]);
  const l = lista(riep);
  const voci = l.reparti.flatMap((r) => r.voci);
  assert.deepEqual(voci.map((v) => [v.alimentoId, v.grammiLordi]), [['pasta-semola', 500]]);
});

test('giorno senza pasti incluso: i pasti fissi si contano comunque per ogni giorno scelto', () => {
  const riep = riepilogoDalPiano(dati(), [MER, GIO], [chiaveEsclusione(MER, 'pranzo'), chiaveEsclusione(MER, 'cena'), chiaveEsclusione(MER, 'dolce')]);
  const r = richiestaDalPiano(riep);
  assert.deepEqual(r.giorni, [MER, GIO]);
  const con = generaSpesa(cat, { ...r, persone: [principale], includiFissi: true });
  const senza = generaSpesa(cat, { ...r, persone: [principale], includiFissi: false });
  assert.ok(con.totaleVoci > senza.totaleVoci);
});

test('selezione vecchia → giorni dal piano: ricette, tipo, dolce e ospiti passano nel piano; i pasti non scelti sono esclusi', () => {
  const vecchia = {
    pasti: [{ giorno: 'mer', pasto: 'pranzo', ricettaId: 'menu-mer-pranzo-b', ospiti: 1 }, { giorno: 'gio', pasto: 'pranzo', ricettaId: 'menu-gio-pranzo-a' }, { giorno: 'gio', pasto: 'cena', ricettaId: 'menu-gio-cena-b', ospiti: 2 }],
    tipi: { mer: 'ON', gio: 'OFF' }, dolci: [{ giorno: 'gio', dolceId: 'crema-proteica', persone: 3 }], persone: ['daniele'], includiFissi: false,
  };
  const piano0 = {};
  const { selezione, piano } = convertiSelezioneVecchia(vecchia, piano0, OGGI);
  assert.deepEqual(piano0, {}, 'non muta l\'input');
  assert.equal(eSelezioneDalPiano(selezione), true);
  assert.deepEqual(selezione.giorni, [MER, GIO]);
  assert.deepEqual([...selezione.esclusi].sort(), [chiaveEsclusione(MER, 'cena'), chiaveEsclusione(MER, 'dolce')].sort());
  assert.equal(selezione.includiFissi, false);
  assert.equal('pasti' in selezione || 'dolci' in selezione || 'tipi' in selezione, false);
  assert.deepEqual(piano[MER], { pranzo: 'menu-mer-pranzo-b', cena: null, tipo: 'ON', pizza: false, ospiti: { pranzo: 1 } });
  assert.deepEqual(piano[GIO].ospiti, { cena: 2, dolce: 2 });
  assert.equal(piano[GIO].dolce, 'crema-proteica');
  // Lo stesso risultato dalla Spesa dal piano: le porzioni degli ospiti ci sono.
  const riep = riepilogoDalPiano(dati(piano), selezione.giorni, selezione.esclusi);
  assert.equal(totaleOspitiRiepilogo(riep), 3);
  // Idempotente: una selezione già nel formato nuovo non cambia.
  assert.deepEqual(convertiSelezioneVecchia(selezione, piano, OGGI), { selezione, piano });
});

test('selezione vecchia con il vecchio dolce unico (includiDolce + dolceId): un dolce per ogni giorno con pasti', () => {
  const vecchia = { pasti: [{ giorno: 'mer', pasto: 'cena', ricettaId: 'menu-mer-cena-a' }], tipi: {}, includiDolce: true, dolceId: 'crema-proteica', persone: ['daniele'] };
  const { piano, selezione } = convertiSelezioneVecchia(vecchia, {}, OGGI);
  assert.equal(piano[MER].dolce, 'crema-proteica');
  assert.deepEqual(selezione.esclusi, [chiaveEsclusione(MER, 'pranzo')]);
});

test('selezione vuota o assente: nessun giorno, nessun cambiamento del piano', () => {
  assert.deepEqual(convertiSelezioneVecchia({ pasti: [], dolci: [] }, { a: 1 }, OGGI).selezione.giorni, []);
  assert.deepEqual(convertiSelezioneVecchia(undefined, {}, OGGI).selezione.giorni, []);
});

test('pacchetto di condivisione: i giorni scelti, gli esclusi e gli ospiti del piano viaggiano; si importa e si legge uguale', () => {
  const piano = conFuoriCasa(conOspitiProgrammati(conPianoGiorno({}, MER, { tipo: 'ON' }), MER, 'cena', 2), MER, 'pranzo', true);
  const spesa = { selezione: { giorni: [MER, GIO], esclusi: [chiaveEsclusione(GIO, 'dolce'), 'strano'], persone: ['daniele'], includiFissi: true }, vociManuali: [], ricorrenti: [] };
  const p = creaPacchetto({ persone: PERSONE_PREDEFINITE, spesa, pianoSettimana: piano }, { oggi: OGGI });
  assert.deepEqual(p.selezione.giorni, [MER, GIO]);
  assert.deepEqual(p.selezione.esclusi, [chiaveEsclusione(GIO, 'dolce')]);
  assert.deepEqual(p.pianoSettimana[MER].ospiti, { cena: 2 });
  assert.deepEqual(p.pianoSettimana[MER].fuori, ['pranzo']);
  const v = validaPacchetto(JSON.parse(JSON.stringify(p)));
  assert.equal(v.ok, true);
  assert.ok(differenze({ persone: PERSONE_PREDEFINITE, spesa: {}, pianoSettimana: {} }, v.pacchetto).some((r) => /2 giorni/.test(r)));
  const locale = { persone: PERSONE_PREDEFINITE, spesa: { selezione: { pasti: [{ giorno: 'lun', pasto: 'cena', ricettaId: 'x' }], tipi: {}, persone: ['daniele'] }, spuntati: ['a'], vociManuali: [], ricorrenti: [] }, pianoSettimana: {} };
  const nuovo = applicaPacchetto(locale, v.pacchetto);
  assert.deepEqual(nuovo.spesa.selezione.giorni, [MER, GIO]);
  assert.equal('pasti' in nuovo.spesa.selezione, false, 'la selezione vecchia non resta');
  assert.deepEqual(nuovo.spesa.spuntati, []);
  assert.deepEqual(nuovo.pianoSettimana[MER].ospiti, { cena: 2 });
});

test('pacchetto vecchio (pasti per nome del giorno) si valida ancora e porta i suoi pasti', () => {
  const vecchio = { tipo: 'mazzini-settimana', v: 1, creato: '2026-11-20', persone: [], selezione: { pasti: [{ giorno: 'mer', pasto: 'cena', ricettaId: 'menu-mer-cena-a', ospiti: 1 }], tipi: { mer: 'ON' }, persone: ['daniele'], includiFissi: true, ospitiPerPasto: true }, vociManuali: [], ricorrenti: [], pianoSettimana: {} };
  const v = validaPacchetto(vecchio);
  assert.equal(v.ok, true);
  assert.equal(v.pacchetto.selezione.pasti[0].ospiti, 1);
  assert.equal('giorni' in v.pacchetto.selezione, false);
});

test('"Cucina per N": usa gli ospiti più alti dei giorni scelti (non esclusi) dal piano; selezione vecchia ancora supportata', () => {
  const store = creaStore({ backend: backendMemoria() });
  store.scrivi('pianoSettimana', conOspitiProgrammati(conOspitiProgrammati({}, MER, 'cena', 2), GIO, 'pranzo', 5));
  store.scrivi('spesa', { selezione: { giorni: [MER], esclusi: [], persone: ['daniele'], includiFissi: true } });
  assert.equal(ospitiMassimiSelezione(store, OGGI), 2);
  assert.equal(personeAttive(store).length, 1 + ospitiMassimiSelezione(store, '2000-01-01'));
  store.scrivi('spesa', { selezione: { giorni: [MER, GIO], esclusi: [chiaveEsclusione(GIO, 'pranzo')], persone: ['daniele'] } });
  assert.equal(ospitiMassimiSelezione(store, OGGI), 2);
  store.scrivi('spesa', { selezione: { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'x', ospiti: 4 }], tipi: {}, persone: ['daniele'] } });
  assert.equal(ospitiMassimiSelezione(store, OGGI), 4);
});
