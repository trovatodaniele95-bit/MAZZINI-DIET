// Verifica della fase "migliorie" (docs/verifica-2.md). Dati REALI di app/dati/.
// I test che descrivono un problema ancora aperto sono marcati { todo: 'W<n>' }: falliscono finché il problema
// non è corretto, ma non fanno fallire `npm test`. Quando una correzione li fa passare, togliere il `todo`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from './aiuti.js';
import { vistaGiorno, conStatoTutti } from '../../app/oggi/diario.js';
import { opzioniVista } from '../../app/oggi/opzioni.js';
import { opzioniVistaDaStore } from '../../app/claude/opzioni.js';
import { costruisciDatiPrompt } from '../../app/claude/dati.js';
import { statisticheSettimanali } from '../../app/progressi/statistiche.js';
import { generaSpesa } from '../../app/spesa/genera.js';
import { pastiDaSettimana } from '../../app/spesa/selezione.js';
import { consumiDaDiario } from '../../app/spesa/dispensa.js';
import { creaPacchetto, validaPacchetto, codifica, decodifica, linkPacchetto, CHIAVI_VIETATE } from '../../app/spesa/condivisione.js';
import { validaRicettaClaude } from '../../app/claude/ricetta.js';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';
import { eseguiMigrazioni, SCHEMA_CORRENTE } from '../../app/nucleo/migrazioni.js';
import { arrotonda, arrotondaNutrienti } from '../../app/nutrizione/calcolo.js';
import { aggiungiGiorni } from '../../app/nucleo/date.js';

const cat = catalogoReale();
const LUN = '2026-11-30'; // lunedì
const PERSONA = [{ id: 'd', nome: 'D', principale: true }];

function storeCon(valori) {
  const store = creaStore({ backend: backendMemoria() });
  for (const [k, v] of Object.entries(valori)) store.scrivi(k, v);
  return store;
}

/** Grammi di pranzo + cena per alimento (senza q.b.), come li mostra Oggi. */
function grammiPastiPrincipali(vista) {
  const m = new Map();
  for (const p of vista.pasti.filter((x) => x.slot === 'pranzo' || x.slot === 'cena')) {
    for (const x of p.voci) if (!x.qb && x.alimentoId) m.set(x.alimentoId, arrotonda((m.get(x.alimentoId) ?? 0) + x.grammi, 1));
  }
  return m;
}

/** Spesa "Dalla settimana" di un solo giorno per la sola persona principale, con le opzioni che Spesa legge dallo store. */
function grammiSpesaDalPiano(store, data, extra = {}) {
  const sel = pastiDaSettimana({ catalogo: cat, pianoSettimana: store.leggi('pianoSettimana', {}), giorniOnAbituali: store.leggi('giorniOnAbituali', null), date: [data] });
  const imp = store.leggi('impostazioni', {});
  const lista = generaSpesa(cat, {
    pasti: sel.pasti, tipi: sel.tipi, persone: PERSONA,
    aggiustamentoKcal: Number(imp.aggiustamentoKcal) || 0, cenaON: imp.cenaON === 'scalata' ? 'scalata' : 'piano', ...extra,
  });
  return new Map(lista.reparti.flatMap((r) => r.voci).filter((x) => !x.qb).map((x) => [x.alimentoId, x.grammiLordi]));
}

function differenze(a, b) {
  const out = [];
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(id) ?? 0; const y = b.get(id) ?? 0;
    if (Math.abs(x - y) > 0.5) out.push(`${id}: Oggi ${x} g / altro ${y} g`);
  }
  return out;
}

const pianoLun = (campi = {}) => ({ [LUN]: { pranzo: 'menu-lun-pranzo-a', cena: 'menu-lun-cena-a', tipo: 'ON', pizza: false, ...campi } });

/* ---------- Coerenza numerica: casi già allineati (guardia contro le regressioni) ---------- */

test('coerenza: giorno ON dal piano con +150 kcal e cena scalata → Oggi, Spesa, riassunto Claude e Progressi danno gli stessi numeri', () => {
  const valori = { pianoSettimana: pianoLun(), impostazioni: { aggiustamentoKcal: 150, cenaON: 'scalata' } };
  const store = storeCon(valori);
  const oggi = vistaGiorno(cat, {}, LUN, opzioniVista(store, LUN));
  assert.deepEqual(differenze(grammiPastiPrincipali(oggi), grammiSpesaDalPiano(store, LUN)), []);
  const slot = oggi.pasti.map((p) => p.slot);
  const diario = conStatoTutti({}, LUN, slot, 'mangiato');
  const vista = vistaGiorno(cat, diario, LUN, opzioniVista(store, LUN));
  const dati = costruisciDatiPrompt({ catalogo: cat, oggi: LUN, diario, impostazioni: valori.impostazioni, valori: { pianoSettimana: valori.pianoSettimana } });
  assert.deepEqual(dati.totaliMangiato, arrotondaNutrienti(vista.totali.mangiato));
  const [sett] = statisticheSettimanali(cat, diario, { oggi: LUN, settimane: 1, opzioni: (d) => opzioniVistaDaStore(valori, d) });
  assert.equal(sett.medie.kcal, arrotonda(vista.totali.mangiato.kcal, 0));
});

/* ---------- W3: giorno pizza, Spesa ≠ Oggi ---------- */

for (const [nome, imp] of [['senza aggiustamento', {}], ['+150 kcal', { aggiustamentoKcal: 150 }], ['−150 kcal', { aggiustamentoKcal: -150 }]]) {
  test(`W3: giorno ON con pizza dal piano (${nome}) → la Spesa compra gli stessi grammi che mostra Oggi`, () => {
    const store = storeCon({ pianoSettimana: pianoLun({ pizza: true }), impostazioni: imp });
    const oggi = vistaGiorno(cat, {}, LUN, opzioniVista(store, LUN));
    assert.equal(oggi.pizza, true);
    assert.deepEqual(differenze(grammiPastiPrincipali(oggi), grammiSpesaDalPiano(store, LUN)), []);
  });
}

/* ---------- W2: mantenimento solo sull'obiettivo ---------- */

test('W2: in mantenimento (+300) le porzioni di pranzo e cena crescono come con un aggiustamento di +300 (F20 coerente con F24)', () => {
  const mant = storeCon({ pianoSettimana: pianoLun(), mantenimento: { inizio: LUN, fino: aggiungiGiorni(LUN, 6), kcal: 300 } });
  const agg = storeCon({ pianoSettimana: pianoLun(), impostazioni: { aggiustamentoKcal: 300 } });
  const vM = vistaGiorno(cat, {}, LUN, opzioniVista(mant, LUN));
  const vA = vistaGiorno(cat, {}, LUN, opzioniVista(agg, LUN));
  assert.deepEqual(vM.obiettivi.kcal, vA.obiettivi.kcal); // già vero oggi
  assert.equal(arrotonda(vM.totali.proiezione.kcal, 0), arrotonda(vA.totali.proiezione.kcal, 0),
    `proiezione in mantenimento ${arrotonda(vM.totali.proiezione.kcal, 0)} kcal contro obiettivo ${vM.obiettivi.kcal.join('–')}`);
});

test('W2: la Spesa di un giorno di mantenimento compra i grammi che Oggi mostra (kcalExtra per giorno della settimana)', () => {
  const store = storeCon({ pianoSettimana: pianoLun(), mantenimento: { inizio: LUN, fino: aggiungiGiorni(LUN, 6), kcal: 300 } });
  const oggi = vistaGiorno(cat, {}, LUN, opzioniVista(store, LUN));
  const spesa = grammiSpesaDalPiano(store, LUN, { kcalExtra: { lun: 300 } });
  assert.deepEqual(differenze(grammiPastiPrincipali(oggi), spesa), []);
  // e le porzioni devono essere davvero più grandi di quelle del piano senza mantenimento
  const base = vistaGiorno(cat, {}, LUN, opzioniVista(storeCon({ pianoSettimana: pianoLun() }), LUN));
  assert.ok(oggi.totali.proiezione.kcal > base.totali.proiezione.kcal + 200);
});

/* ---------- W1: l'aggiustamento riscrive il passato ---------- */

test('W1: "Applica +150 kcal" oggi non cambia i grammi né le kcal dei giorni passati già segnati come mangiati', () => {
  const passato = aggiungiGiorni(LUN, -7);
  const slot = vistaGiorno(cat, {}, passato).pasti.map((p) => p.slot);
  const diario = conStatoTutti({}, passato, slot, 'mangiato');
  const prima = storeCon({ diario });
  const dopo = storeCon({ diario, impostazioni: { aggiustamentoKcal: 150, storicoAggiustamenti: [{ data: LUN, codice: 'aumenta', deltaKcal: 150 }] } });
  const vPrima = vistaGiorno(cat, diario, passato, opzioniVista(prima, passato));
  const vDopo = vistaGiorno(cat, diario, passato, opzioniVista(dopo, passato));
  assert.equal(arrotonda(vDopo.totali.mangiato.kcal, 0), arrotonda(vPrima.totali.mangiato.kcal, 0));
  assert.deepEqual(differenze(grammiPastiPrincipali(vPrima), grammiPastiPrincipali(vDopo)), []);
  assert.deepEqual(vDopo.obiettivi.kcal, vPrima.obiettivi.kcal);
});

test('W1 (guardia): dal giorno di "Applica" in poi le porzioni aggiustate valgono', () => {
  const store = storeCon({ impostazioni: { aggiustamentoKcal: 150, storicoAggiustamenti: [{ data: LUN, codice: 'aumenta', deltaKcal: 150 }] } });
  const base = vistaGiorno(cat, {}, LUN, opzioniVista(storeCon({}), LUN));
  const agg = vistaGiorno(cat, {}, LUN, opzioniVista(store, LUN));
  assert.ok(agg.totali.proiezione.kcal > base.totali.proiezione.kcal + 100);
});

/* ---------- W4: scarico della dispensa con grammi diversi da Oggi ---------- */

test('W4: "Scarica quanto ho mangiato" usa gli stessi grammi di Oggi (ON abituale, piano della settimana, aggiustamento)', () => {
  const valori = {
    giorniOnAbituali: [true, true, true, true, true, true, true],
    pianoSettimana: { [LUN]: { pranzo: 'menu-lun-pranzo-b', cena: 'menu-lun-cena-b', tipo: 'ON', pizza: false } },
    impostazioni: { aggiustamentoKcal: 150 },
  };
  const store = storeCon(valori);
  const slot = vistaGiorno(cat, {}, LUN, opzioniVista(store, LUN)).pasti.map((p) => p.slot);
  const diario = conStatoTutti({}, LUN, slot, 'mangiato');
  const vista = vistaGiorno(cat, diario, LUN, opzioniVista(store, LUN));
  const attesi = new Map();
  for (const p of vista.pasti) for (const x of p.voci) if (!x.qb && x.grammi > 0) attesi.set(x.alimentoId, arrotonda((attesi.get(x.alimentoId) ?? 0) + x.grammi, 1));
  const consumi = new Map(consumiDaDiario(cat, diario, LUN, LUN, (d) => opzioniVista(store, d)).map((c) => [c.alimentoId, c.grammi]));
  assert.deepEqual(differenze(attesi, consumi), []);
});

/* ---------- W14: acqua nel riassunto per Claude ---------- */

test('W14: il riassunto per Claude contiene l\'acqua del giorno e il suo obiettivo (F15)', () => {
  const dati = costruisciDatiPrompt({ catalogo: cat, oggi: LUN, diario: {}, valori: { acqua: { [LUN]: 1500 } } });
  assert.deepEqual(dati.acqua, { ml: 1500, obiettivo: 2500 });
});

/* ---------- Migrazione dello schema: backup e dati della versione precedente (schema 1) ---------- */

/** Backup come lo scriveva la versione precedente (app/nucleo/store.js prima della fase migliorie: niente campo `schema`). */
function backupSchema1() {
  const diario = {
    '2026-11-20': { tipo: 'ON', scelte: { pranzo: 'menu-ven-pranzo-b', dolce: 'crema-proteica' }, pasti: { colazione: { stato: 'mangiato' }, pranzo: { stato: 'mangiato', voci: [{ alimentoId: 'riso-bianco', grammi: 90, ruolo: 'A' }, { alimentoId: 'petto-pollo', grammi: 150, ruolo: 'B' }], origine: 'manuale' } }, extra: [{ id: 'x1', nome: 'Frutta', voci: [{ alimentoId: 'mela', grammi: 150 }] }] },
    '2026-11-21': { tipo: 'OFF', pizza: true, pasti: { cena: { stato: 'saltato' } } },
  };
  return {
    formato: 'mazzini-diet-backup', versione: 1, esportatoIl: '2026-11-22T08:00:00.000Z',
    dati: {
      profilo: { nome: 'Prova', altezzaCm: null, annoNascita: null, note: 'nota inventata' },
      impostazioni: { tema: 'scuro', dataInizioPiano: '2026-10-01', aggiustamentoKcal: 150, storicoAggiustamenti: [{ data: '2026-11-10', codice: 'aumenta', deltaKcal: 150 }], fontiAttivita: ['fitbit'], schemaClaude: 'https' },
      diario,
      misure: { giorni: { '2026-11-20': { peso: 80.1, vita: 88, passi: 9000, sonnoMin: 420, forza: 'su' } } },
      persone: [{ id: 'daniele', nome: 'Daniele', principale: true }, { id: 'papa', nome: 'Papà', principale: false }],
      spesa: { selezione: { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'menu-lun-pranzo-a' }], tipi: { lun: 'ON' }, persone: ['daniele'], includiFissi: true, includiDolce: false, dolceId: 'crema-proteica' }, spuntati: ['pasta-semola'], vociManuali: [{ id: 'm1', testo: 'Detersivo', reparto: 'altro' }] },
      dispensa: [{ alimentoId: 'olio-evo', grammi: 500 }],
      'ricette-utente': { aggiunte: [{ id: 'utente-prova', nome: 'Prova', categoria: 'primi', pasti: ['pranzo'], ingredienti: [{ alimentoId: 'pasta-semola', grammi: 80, ruolo: 'A' }, { alimentoId: 'tonno-naturale', grammi: 120, ruolo: 'B' }], procedimento: 'Cuoci. Condisci.', tag: ['pasta', 'pesce-scatola'], cucina: 'italiana', tempoMin: 15, fonte: 'utente' }], nascoste: ['primi-pasta-zucchine-gamberi'] },
      'salute-log': [{ il: '2026-11-20T07:00:00.000Z', giorni: 1, scartati: 0, origine: 'appunti' }],
    },
  };
}

test('migrazione: un backup della versione precedente (schema 1) si importa senza perdere nulla', () => {
  const vecchio = backupSchema1();
  const store = creaStore({ backend: backendMemoria() });
  const esito = store.importa(vecchio);
  assert.deepEqual(esito.scartate, []);
  assert.equal(esito.ripuliti, 0);
  for (const [k, v] of Object.entries(vecchio.dati)) {
    // A12: la migrazione 2→3 riporta il tema ad automatico, tutto il resto resta com'era.
    const atteso = k === 'ricette-utente' ? { modificate: {}, ...v } : k === 'impostazioni' ? { ...v, tema: 'auto' } : v;
    assert.deepEqual(store.leggi(k), atteso, k);
  }
  // Il riesportato porta lo schema corrente e gli stessi dati.
  const nuovo = store.esporta();
  assert.equal(nuovo.schema, SCHEMA_CORRENTE);
  assert.deepEqual(Object.keys(nuovo.dati).sort(), Object.keys(vecchio.dati).sort());
});

test('migrazione: i dati di localStorage della versione precedente (senza _schema) vengono portati allo schema corrente senza perdite', async () => {
  const vecchio = backupSchema1();
  const backend = backendMemoria();
  for (const [k, v] of Object.entries(vecchio.dati)) backend.setItem('md1:' + k, JSON.stringify(v));
  const store = creaStore({ backend });
  let copia = null;
  const esito = await eseguiMigrazioni(store, { copiaSicurezza: async (s) => { copia = s; } });
  assert.equal(esito.stato, 'aggiornato');
  assert.equal(store.leggi('_schema'), SCHEMA_CORRENTE);
  assert.ok(copia && copia.dati.diario, 'copia di sicurezza prima della migrazione');
  for (const [k, v] of Object.entries(vecchio.dati)) {
    // A12: la migrazione 2→3 riporta il tema ad automatico, tutto il resto resta com'era.
    const atteso = k === 'ricette-utente' ? { modificate: {}, ...v } : k === 'impostazioni' ? { ...v, tema: 'auto' } : v;
    assert.deepEqual(store.leggi(k), atteso, k);
  }
  // Il giorno con voci modificate si legge ancora.
  const v = vistaGiorno(cat, store.leggi('diario'), '2026-11-20', opzioniVista(store, '2026-11-20'));
  assert.equal(v.pasti.find((p) => p.slot === 'pranzo').modificato, true);
});

/* ---------- Privacy e sicurezza ---------- */

test('privacy: il pacchetto e il link della spesa non contengono misure, diario, profilo né valori corporei', async () => {
  const dati = {
    persone: [{ id: 'daniele', nome: 'Daniele', principale: true, fattore: 1 }, { id: 'papa', nome: 'Papà', principale: false, fattore: 1.2 }],
    spesa: { selezione: { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'menu-lun-pranzo-a' }], tipi: { lun: 'ON' }, persone: ['daniele', 'papa'] }, vociManuali: [{ id: 'm1', testo: 'Caffè' }] },
    pianoSettimana: pianoLun(),
    // chiavi personali passate per errore: non devono entrare
    misure: { giorni: { [LUN]: { peso: 83.7 } } }, diario: { [LUN]: { tipo: 'ON' } }, profilo: { nome: 'Prova', note: 'segreto-xyz' },
  };
  const p = creaPacchetto(dati, { oggi: LUN });
  const testo = JSON.stringify(p);
  for (const k of CHIAVI_VIETATE) assert.ok(!(k in p), k);
  for (const s of ['83.7', 'segreto-xyz', 'peso', 'misure', 'diario', 'profilo']) assert.ok(!testo.includes(s), s);
  const payload = await codifica(p);
  const link = linkPacchetto('https://esempio.invalid/app/', payload);
  assert.match(link, /^https:\/\/esempio\.invalid\/app\/#\/spesa\/importa\/[A-Za-z0-9_-]+$/);
  assert.ok(!/Daniele|Pap|83/.test(link), 'il link non contiene testo in chiaro');
  assert.deepEqual(await decodifica(payload), p);
});

test('sicurezza: un pacchetto manomesso viene ripulito (campi ignoti scartati, id non validi tolti, tipi forzati)', () => {
  const r = validaPacchetto({
    tipo: 'mazzini-settimana', v: 1, misure: { giorni: { x: { peso: 1 } } }, diario: { a: 1 },
    persone: [{ id: 'ok', nome: 'A', fattore: 99 }, { id: '<script>', nome: 'B' }, { id: 'n', nome: '' }],
    selezione: { pasti: [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'menu-lun-pranzo-a', extra: 1 }, { giorno: 'xyz', pasto: 'pranzo', ricettaId: 'a' }], tipi: { lun: 'ON', mar: 'MAYBE' } },
    pianoSettimana: { [LUN]: { tipo: 'ON', pizza: 'sì', pranzo: 5 }, 'non-data': {} },
  });
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.pacchetto).sort(), ['creato', 'persone', 'pianoSettimana', 'ricorrenti', 'selezione', 'tipo', 'v', 'vociManuali']);
  assert.deepEqual(r.pacchetto.persone, [{ id: 'ok', nome: 'A', fattore: 3, principale: false }]);
  assert.deepEqual(r.pacchetto.selezione.pasti, [{ giorno: 'lun', pasto: 'pranzo', ricettaId: 'menu-lun-pranzo-a' }]);
  assert.deepEqual(r.pacchetto.selezione.tipi, { lun: 'ON' });
  assert.deepEqual(r.pacchetto.pianoSettimana, { [LUN]: { pranzo: null, cena: null, tipo: 'ON', pizza: false } });
  assert.equal(validaPacchetto({ tipo: 'altro' }).ok, false);
  assert.equal(validaPacchetto({ tipo: 'mazzini-settimana', v: 99 }).ok, false);
});

test('sicurezza: una ricetta da Claude con id inventati, ruoli o grammi non validi viene rifiutata', () => {
  const base = { nome: 'X', categoria: 'primi', pasti: ['pranzo'], cucina: 'italiana', tag: ['pasta', 'veloce'], tempoMin: 10, procedimento: 'Cuoci. Servi.' };
  const no1 = validaRicettaClaude(JSON.stringify({ ...base, ingredienti: [{ alimentoId: 'alimento-inventato', grammi: 80, ruolo: 'A' }] }), cat);
  const no2 = validaRicettaClaude(JSON.stringify({ ...base, ingredienti: [{ alimentoId: 'petto-pollo', grammi: -5, ruolo: 'B' }] }), cat);
  const no3 = validaRicettaClaude(JSON.stringify({ ...base, ingredienti: [{ alimentoId: 'petto-pollo', grammi: 100, ruolo: 'Z' }] }), cat);
  const no4 = validaRicettaClaude('nessun JSON qui', cat);
  for (const r of [no1, no2, no3, no4]) { assert.equal(r.ok, false); assert.equal(r.ricetta, null); }
});
