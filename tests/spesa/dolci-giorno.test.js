// Dolci giorno per giorno (G3b): scelta nel piano e nel diario, giorno pizza, spesa con dolci diversi e persone, vecchie selezioni.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from '../integrazione/aiuti.js';
import { vistaGiorno, conScelta, dolciSceglibili, kcalDolce } from '../../app/oggi/diario.js';
import { conPianoGiorno, conPianoDaVista } from '../../app/piano/settimana.js';
import { generaSpesa, PERSONE_PREDEFINITE } from '../../app/spesa/genera.js';
import { dolciDaDate, dolciDellaSelezione, impostaDolce, impostaPersoneDolce, limitaPersone } from '../../app/spesa/dolci.js';
import { creaPacchetto, validaPacchetto } from '../../app/spesa/condivisione.js';

const cat = catalogoReale();
const LUN = '2026-11-30';
const MAR = '2026-12-01';
const MER = '2026-12-02';
const principale = PERSONE_PREDEFINITE[0];
const voci = (l) => Object.fromEntries(l.reparti.flatMap((r) => r.voci).map((v) => [v.alimentoId, v]));
const dolceDi = (id) => cat.piano.dolci.find((d) => d.id === id);
const grammi = (id, alimento) => dolceDi(id).voci.find((v) => v.alimentoId === alimento)?.grammi ?? 0;
const spesa = (extra) => generaSpesa(cat, { pasti: [], tipi: {}, persone: [principale], includiFissi: false, ...extra });

test('piano: ci sono 14 dolci con kcal calcolate dal codice', () => {
  const l = dolciSceglibili(cat);
  assert.equal(l.length, 14);
  assert.ok(l.every((d) => d.kcal > 50 && d.kcal < 400));
  assert.equal(kcalDolce(cat, 'crema-proteica'), l.find((d) => d.id === 'crema-proteica').kcal);
});

test('dolce per giorno: dolci diversi in giorni diversi, gli altri giorni restano al predefinito', () => {
  let diario = conScelta({}, LUN, { dolce: 'skyr-frutti-bosco' });
  diario = conScelta(diario, MAR, { dolce: null });
  assert.equal(vistaGiorno(cat, diario, LUN).scelte.dolce, 'skyr-frutti-bosco');
  assert.equal(vistaGiorno(cat, diario, LUN).origineDolce, 'diario');
  assert.equal(vistaGiorno(cat, diario, MAR).scelte.dolce, null);
  assert.ok(!vistaGiorno(cat, diario, MAR).pasti.some((p) => p.slot === 'dolce'));
  const mer = vistaGiorno(cat, diario, MER);
  assert.equal(mer.scelte.dolce, 'crema-proteica');
  assert.equal(mer.origineDolce, 'predefinito');
});

test('dolce nel piano della settimana: vale per quel giorno, il diario ha la precedenza', () => {
  let piano = conPianoGiorno({}, LUN, { dolce: 'fondente-frutta' });
  piano = conPianoGiorno(piano, MAR, { dolce: null });
  const v = (d, diario = {}) => vistaGiorno(cat, diario, d, { pianoSettimana: piano });
  assert.equal(v(LUN).scelte.dolce, 'fondente-frutta');
  assert.equal(v(LUN).origineDolce, 'piano');
  assert.equal(v(MAR).scelte.dolce, null);
  assert.equal(v(MER).scelte.dolce, 'crema-proteica');
  assert.equal(v(LUN, conScelta({}, LUN, { dolce: 'pancake-proteico' })).scelte.dolce, 'pancake-proteico');
  // Cambiare altro nel piano non perde il dolce.
  assert.equal(conPianoGiorno(piano, LUN, { tipo: 'ON' })[LUN].dolce, 'fondente-frutta');
});

test('conPianoDaVista fotografa il dolce solo se scelto', () => {
  assert.ok(!('dolce' in conPianoDaVista({}, vistaGiorno(cat, {}, LUN))[LUN]));
  const scelto = vistaGiorno(cat, conScelta({}, LUN, { dolce: 'mela-cotta-noci' }), LUN);
  assert.equal(conPianoDaVista({}, scelto)[LUN].dolce, 'mela-cotta-noci');
});

test('giorno pizza: solo i dolci ammessi (più quello già scelto)', () => {
  const ammessi = cat.menu.pizza.dolciAmmessi;
  assert.deepEqual(dolciSceglibili(cat, { pizza: true }).map((d) => d.id), ammessi);
  assert.ok(dolciSceglibili(cat, { pizza: true, corrente: 'pancake-proteico' }).some((d) => d.id === 'pancake-proteico'));
  assert.equal(dolciSceglibili(cat, { pizza: false }).length, 14);
});

test('spesa: un dolce diverso per ogni giorno', () => {
  const dolci = [{ giorno: 'lun', dolceId: 'skyr-frutti-bosco', persone: 1 }, { giorno: 'mar', dolceId: 'pancake-proteico', persone: 1 }];
  const l = voci(spesa({ dolci }));
  assert.equal(l.skyr.grammiLordi, grammi('skyr-frutti-bosco', 'skyr'));
  assert.equal(l['fiocchi-avena'].grammiLordi, grammi('pancake-proteico', 'fiocchi-avena'));
  assert.equal(l.uovo.grammiLordi, grammi('pancake-proteico', 'uovo'));
});

test('spesa: persone per un solo giorno (1 = solo tu, ospiti nel "di cui")', () => {
  const g = (persone) => voci(spesa({ dolci: [{ giorno: 'mer', dolceId: 'skyr-frutti-bosco', persone }] })).skyr;
  const base = grammi('skyr-frutti-bosco', 'skyr');
  assert.equal(g(1).grammiLordi, base);
  assert.equal(g(1).grammiOspiti, undefined);
  assert.equal(g(4).grammiLordi, base * 4);
  assert.equal(g(4).grammiOspiti, base * 3);
  // Lo stesso dolce in due giorni si somma.
  const due = voci(spesa({ dolci: [{ giorno: 'lun', dolceId: 'skyr-frutti-bosco', persone: 2 }, { giorno: 'mar', dolceId: 'skyr-frutti-bosco', persone: 1 }] })).skyr;
  assert.equal(due.grammiLordi, base * 3);
});

test('spesa: i dolci si sommano ai pasti e non toccano le altre quantità', () => {
  const pasti = [{ giorno: 'lun', pasto: 'pranzo', ricettaId: cat.menu.giorni[0].pranzo[0] }];
  const senza = voci(spesa({ pasti, tipi: { lun: 'OFF' }, dolci: [] }));
  const con = voci(spesa({ pasti, tipi: { lun: 'OFF' }, dolci: [{ giorno: 'lun', dolceId: 'budino-proteico', persone: 2 }] }));
  assert.equal(con['budino-proteico'].grammiLordi, 400);
  for (const [id, v] of Object.entries(senza)) if (id !== 'budino-proteico') assert.equal(con[id].grammiLordi, v.grammiLordi);
});

test('vecchie selezioni: includiDolce e dolceId valgono per ogni giorno con pasti, solo per la persona principale', () => {
  const pasti = [{ giorno: 'lun', pasto: 'pranzo', ricettaId: cat.menu.giorni[0].pranzo[0] }, { giorno: 'mer', pasto: 'cena', ricettaId: cat.menu.giorni[2].cena[0] }];
  const vecchia = { pasti, tipi: {}, persone: [principale], includiFissi: false, includiDolce: true, dolceId: 'skyr-frutti-bosco' };
  assert.deepEqual(dolciDellaSelezione(vecchia), [{ giorno: 'lun', dolceId: 'skyr-frutti-bosco', persone: 1 }, { giorno: 'mer', dolceId: 'skyr-frutti-bosco', persone: 1 }]);
  const a = voci(generaSpesa(cat, vecchia));
  const b = voci(generaSpesa(cat, { ...vecchia, includiDolce: false, dolceId: null, dolci: dolciDellaSelezione(vecchia) }));
  assert.deepEqual(a, b);
  assert.equal(a.skyr.grammiLordi, grammi('skyr-frutti-bosco', 'skyr') * 2);
  assert.deepEqual(dolciDellaSelezione({ pasti, includiDolce: false, dolceId: 'x' }), []);
});

test('elenco dolci: un solo dolce per giorno, persone da 1 a 13, immutabile', () => {
  const v = [{ giorno: 'lun', dolceId: 'a', persone: 2 }];
  const n = impostaDolce(v, 'lun', 'b');
  assert.deepEqual(n, [{ giorno: 'lun', dolceId: 'b', persone: 2 }]);
  assert.deepEqual(impostaDolce(v, 'lun', null), []);
  assert.equal(v[0].dolceId, 'a');
  assert.equal(impostaPersoneDolce(v, 'lun', 99)[0].persone, 13);
  assert.equal(impostaPersoneDolce(v, 'lun', 0)[0].persone, 1);
  assert.equal(limitaPersone('x'), 1);
  assert.deepEqual(dolciDellaSelezione({ dolci: [{ giorno: 'lun', dolceId: 'a' }, { giorno: 'lun', dolceId: 'b' }, { giorno: 'xxx', dolceId: 'c' }, { giorno: 'dom', dolceId: 'd', persone: 3 }] }),
    [{ giorno: 'lun', dolceId: 'a', persone: 1 }, { giorno: 'dom', dolceId: 'd', persone: 3 }]);
});

test('pacchetto: i dolci per giorno e il dolce del piano viaggiano; i vecchi pacchetti si convertono', () => {
  const sel = { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'r1' }], tipi: {}, persone: ['daniele'], includiFissi: true, dolci: [{ giorno: 'lun', dolceId: 'fondente-frutta', persone: 3 }] };
  const p = creaPacchetto({ persone: PERSONE_PREDEFINITE, spesa: { selezione: sel }, pianoSettimana: { '2026-12-01': { pranzo: null, cena: null, tipo: 'OFF', pizza: false, dolce: null } } }, { oggi: LUN });
  assert.deepEqual(p.selezione.dolci, [{ giorno: 'lun', dolceId: 'fondente-frutta', persone: 3 }]);
  assert.equal(p.pianoSettimana['2026-12-01'].dolce, null);
  const r = validaPacchetto(JSON.parse(JSON.stringify(p)));
  assert.equal(r.ok, true);
  assert.deepEqual(r.pacchetto.selezione.dolci, p.selezione.dolci);
  const vecchio = creaPacchetto({ persone: PERSONE_PREDEFINITE, spesa: { selezione: { ...sel, dolci: undefined, includiDolce: true, dolceId: 'fondente-frutta' } }, pianoSettimana: {} }, { oggi: LUN });
  assert.deepEqual(vecchio.selezione.dolci, [{ giorno: 'lun', dolceId: 'fondente-frutta', persone: 1 }]);
});

test('scorciatoie: un dolce per giorno scelto, "Nessun dolce" resta senza, 1 persona', () => {
  const mappa = { [LUN]: 'crema-proteica', [MAR]: null }; const dolceDel = (d) => (d in mappa ? mappa[d] : 'skyr-frutti-bosco');
  const r = dolciDaDate([LUN, MAR, MER], ['lun', 'mar', 'mer'], dolceDel);
  assert.deepEqual(r, [{ giorno: 'lun', dolceId: 'crema-proteica', persone: 1 }, { giorno: 'mer', dolceId: 'skyr-frutti-bosco', persone: 1 }]);
  assert.deepEqual(dolciDaDate([LUN, MER], ['mer'], dolceDel).map((d) => d.giorno), ['mer']);
});
