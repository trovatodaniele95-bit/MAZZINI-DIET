import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analizzaScontrino, chiaveRiga, formatoDaDescrizione, proponiAlimento, preparaRighe, grammiRiga, cosaManca, grammiPezzoPredefinito,
  leggiMemoria, registraInMemoria, cercaInMemoria, rimuoviDaMemoria, correggiInMemoria, applicaScontrino, MAX_MEMORIA,
} from '../../app/spesa/scontrino.js';

export const SCONTRINO = `CONAD CITY
VIA ROMA 12 - 20100 MILANO
P.IVA 01234567890
DOCUMENTO COMMERCIALE
di vendita o prestazione
LATTE PARZ SCREM 1L      1,29 A
YOGURT GRECO 0% 2 x 1,19    2,38 A
PETTO POLLO FETTE   6,89 B
BANANE
0,532 kg x 2,99 EUR/kg    1,59
SCONTO 10%                 -0,16
UOVA FRESCHE 6 PZ   2,10 A
POMODORI CILIEGINO
PESO KG 0,412 x 3,50 €/kg
1,44
DETERSIVO PIATTI 1,50 B
PASTA PENNE 500G 0,89
MOZZARELLA 125G
3 x 0,79   2,37
SUBTOTALE   19,54
TOTALE COMPLESSIVO 19,38
IVA 4% 0,12
PAGAMENTO ELETTRONICO 19,38
Arrivederci`;

const alimenti = new Map([
  ['latte-scremato', { id: 'latte-scremato', nome: 'Latte scremato', tag: ['latticini'], confezione: null, unita: null }],
  ['yogurt-greco-0', { id: 'yogurt-greco-0', nome: 'Yogurt greco 0%', tag: ['latticini'], confezione: { grammi: 500 } }],
  ['petto-pollo', { id: 'petto-pollo', nome: 'Petto di pollo', tag: ['carne-bianca'] }],
  ['coscia-pollo', { id: 'coscia-pollo', nome: 'Coscia di pollo senza pelle', tag: ['carne-bianca'] }],
  ['banana', { id: 'banana', nome: 'Banana', tag: ['frutta'], unita: { nome: 'banana', plurale: 'banane', grammi: 120 } }],
  ['uovo', { id: 'uovo', nome: 'Uovo di gallina', tag: ['uova'], unita: { nome: 'uovo', plurale: 'uova', grammi: 55 } }],
  ['pomodorini', { id: 'pomodorini', nome: 'Pomodorini', tag: ['verdura'] }],
  ['pasta-semola', { id: 'pasta-semola', nome: 'Pasta di semola', tag: ['pasta'], confezione: { grammi: 500 } }],
  ['mozzarella-light', { id: 'mozzarella-light', nome: 'Mozzarella light', tag: ['latticini'] }],
]);

test('analizzaScontrino: righe, quantità, pesi, sconti e totale', () => {
  const r = analizzaScontrino(SCONTRINO);
  assert.equal(r.totale, 19.38);
  assert.deepEqual(r.righe.map((x) => x.testo), [
    'LATTE PARZ SCREM 1L', 'YOGURT GRECO 0%', 'PETTO POLLO FETTE', 'BANANE', 'UOVA FRESCHE 6 PZ', 'POMODORI CILIEGINO', 'DETERSIVO PIATTI', 'PASTA PENNE 500G', 'MOZZARELLA 125G',
  ]);
  const per = Object.fromEntries(r.righe.map((x) => [x.testo, x]));
  assert.equal(per['LATTE PARZ SCREM 1L'].prezzo, 1.29);
  assert.equal(per['LATTE PARZ SCREM 1L'].formatoGrammi, 1000);
  assert.equal(per['YOGURT GRECO 0%'].quantita, 2);
  assert.equal(per['YOGURT GRECO 0%'].prezzo, 2.38);
  assert.equal(per.BANANE.pesoGrammi, 532);
  assert.equal(per.BANANE.prezzo, 1.59);
  assert.equal(per.BANANE.sconto, 0.16);
  assert.equal(per['POMODORI CILIEGINO'].pesoGrammi, 412); // "PESO KG 0,412 x 3,50" sulla riga dopo, prezzo sulla successiva
  assert.equal(per['POMODORI CILIEGINO'].prezzo, 1.44);
  assert.equal(per['MOZZARELLA 125G'].quantita, 3); // descrizione sola, poi "3 x 0,79  2,37"
  assert.equal(per['MOZZARELLA 125G'].prezzo, 2.37);
  assert.equal(per['PASTA PENNE 500G'].formatoGrammi, 500);
  assert.ok(!r.righe.some((x) => /IVA|TOTALE|PAGAMENTO|ARRIVEDERCI|VIA ROMA/i.test(x.testo)), 'intestazione, IVA e pagamenti non sono acquisti');
});

test('analizzaScontrino: prezzo calcolato da peso e quantità, sconto con importo negativo, "0,16-", testo vuoto', () => {
  const r = analizzaScontrino('BANANE\n0,500 kg x 2,00 €/kg\nLATTE 1,00\n-0,20\nPANE 2,00\nSCONTO PROMO 0,50-\nTOTALE EURO 2,30');
  assert.equal(r.righe[0].prezzo, 1);
  assert.equal(r.righe[1].sconto, 0.2);
  assert.equal(r.righe[2].sconto, 0.5);
  assert.equal(r.totale, 2.3);
  assert.deepEqual(analizzaScontrino('').righe, []);
  assert.equal(analizzaScontrino(null).totale, null);
  assert.equal(analizzaScontrino('PASTA 0,89\nTOTALE 0,89').totale, 0.89);
});

test('chiaveRiga: stessa chiave per lo stesso prodotto, indifferente a maiuscole, accenti e spazi', () => {
  assert.equal(chiaveRiga('LATTE  PARZ. SCREM 1 L'), chiaveRiga('latte parz screm 1l'));
  assert.equal(chiaveRiga('Caffè 250 g'), 'caffe 250g');
  assert.equal(chiaveRiga('0001234567 PASTA'), 'pasta');
});

test('formatoDaDescrizione: g, kg, ml, l e multipli', () => {
  assert.equal(formatoDaDescrizione('PASTA 500G'), 500);
  assert.equal(formatoDaDescrizione('LATTE 1,5L'), 1500);
  assert.equal(formatoDaDescrizione('YOGURT 6X125G'), 750);
  assert.equal(formatoDaDescrizione('PANE'), null);
});

test('proponiAlimento: propone con somiglianza, la lista decide a parità, niente sotto soglia', () => {
  const tutti = [...alimenti.values()];
  assert.equal(proponiAlimento('LATTE PARZ SCREM 1L', tutti).alimento.id, 'latte-scremato');
  assert.equal(proponiAlimento('BANANE', tutti).alimento.id, 'banana');
  assert.equal(proponiAlimento('UOVA FRESCHE 6 PZ', tutti).alimento.id, 'uovo');
  assert.equal(proponiAlimento('PETTO POLLO FETTE', tutti).alimento.id, 'petto-pollo');
  assert.equal(proponiAlimento('COSCIA POLLO', tutti).alimento.id, 'coscia-pollo');
  const paste = [{ id: 'pasta-a', nome: 'Pasta alfa' }, { id: 'pasta-b', nome: 'Pasta beta' }];
  assert.equal(proponiAlimento('PASTA', paste, { listaIds: new Set(['pasta-b']) }).alimento.id, 'pasta-b', 'a parità vince l\'alimento della lista');
  assert.equal(proponiAlimento('DETERSIVO PIATTI', tutti), null);
  assert.equal(proponiAlimento('', tutti), null);
});

test('preparaRighe: la memoria vince sulla proposta; ignorata o alimento sparito', () => {
  const letto = analizzaScontrino(SCONTRINO).righe;
  const memoria = registraInMemoria(null, [
    { chiave: 'detersivo piatti', testo: 'DETERSIVO PIATTI', ignora: true },
    { chiave: 'banane', testo: 'BANANE', alimentoId: 'banana', grammiPezzo: 120 },
    { chiave: 'petto pollo fette', testo: 'PETTO POLLO FETTE', alimentoId: 'sparito', grammiPezzo: 400 },
  ], '2026-12-01');
  const r = preparaRighe(letto, { memoria, alimenti });
  const per = Object.fromEntries(r.map((x) => [x.testo, x]));
  assert.equal(per['DETERSIVO PIATTI'].ignora, true);
  assert.equal(per['DETERSIVO PIATTI'].stato, 'riconosciuta');
  assert.equal(per.BANANE.stato, 'riconosciuta');
  assert.equal(per.BANANE.alimentoId, 'banana');
  assert.equal(per['PETTO POLLO FETTE'].stato, 'proposta', 'alimento della memoria non più nel catalogo: si ripropone');
  assert.equal(per['PETTO POLLO FETTE'].alimentoId, 'petto-pollo');
  assert.equal(per['LATTE PARZ SCREM 1L'].grammiPezzo, 1000, 'il formato letto è la confezione');
  assert.equal(per['UOVA FRESCHE 6 PZ'].grammiPezzo, 55);
});

test('grammiRiga e cosaManca: peso letto, pezzi × grammi, righe da completare', () => {
  assert.equal(grammiRiga({ peso: 532, pezzi: 1, grammiPezzo: 120 }), 532);
  assert.equal(grammiRiga({ peso: null, pezzi: 3, grammiPezzo: 125 }), 375);
  assert.equal(grammiRiga({ peso: null, pezzi: 1, grammiPezzo: null }), null);
  assert.equal(grammiRiga({ ignora: true }), 0);
  assert.match(cosaManca({ ignora: false, alimentoId: null }), /Scegli/);
  assert.match(cosaManca({ ignora: false, alimentoId: 'x', metti: true, peso: null, pezzi: 1, grammiPezzo: null }), /quantità/);
  assert.equal(cosaManca({ ignora: false, alimentoId: 'x', metti: false, pezzi: 1, grammiPezzo: null }), null);
  assert.equal(cosaManca({ ignora: true }), null);
  assert.equal(grammiPezzoPredefinito(alimenti.get('pasta-semola')), 500);
  assert.equal(grammiPezzoPredefinito(alimenti.get('pasta-semola'), 250), 250);
  assert.equal(grammiPezzoPredefinito({}), null);
});

test('memoria: lettura tollerante, registrazione, correzione, rimozione, massimo', () => {
  assert.deepEqual(leggiMemoria(undefined), { versione: 1, righe: [] }); // backup vecchi senza la chiave
  assert.deepEqual(leggiMemoria({ righe: [{ chiave: '' }, null, { chiave: 'a' }, { chiave: 'b', alimentoId: 'x', grammiPezzo: -3 }] }).righe.map((x) => [x.chiave, x.grammiPezzo]), [['b', null]]);
  let m = registraInMemoria(null, [{ chiave: 'latte', testo: 'LATTE', alimentoId: 'latte-scremato', grammiPezzo: 1000 }, { chiave: 'x', alimentoId: null, ignora: false }], '2026-12-01');
  assert.equal(m.righe.length, 1, 'senza alimento né ignora non si ricorda');
  m = registraInMemoria(m, [{ chiave: 'latte', testo: 'LATTE', alimentoId: 'latte-scremato', grammiPezzo: 500 }], '2026-12-08');
  assert.equal(cercaInMemoria(m, 'latte').volte, 2);
  assert.equal(cercaInMemoria(m, 'latte').grammiPezzo, 500);
  m = correggiInMemoria(m, 'latte', { ignora: true });
  assert.equal(cercaInMemoria(m, 'latte').ignora, true);
  assert.equal(cercaInMemoria(m, 'latte').alimentoId, null);
  assert.equal(rimuoviDaMemoria(m, 'latte').righe.length, 0);
  const molte = registraInMemoria(null, Array.from({ length: MAX_MEMORIA + 20 }, (_, i) => ({ chiave: 'k' + i, alimentoId: 'a' })), '2026-12-01');
  assert.equal(molte.righe.length, MAX_MEMORIA);
});

test('applicaScontrino: spunta la lista (anche in parte), aggiunge anche fuori lista, ricorda, accumula il totale', () => {
  const lista = { reparti: [{ id: 'r', voci: [
    { alimentoId: 'banana', grammi: 600, inDispensa: false }, { alimentoId: 'uovo', grammi: 110, inDispensa: false }, { alimentoId: 'mozzarella-light', grammi: 125, inDispensa: true },
  ] }] };
  const spesa = { spuntati: [], vociManuali: [{ id: 'm-1', testo: 'Pasta', alimentoId: 'pasta-semola', grammi: 500 }, { id: 'm-2', testo: 'Detersivo' }], totaleScontrini: 5 };
  const righe = preparaRighe(analizzaScontrino(SCONTRINO).righe, { alimenti });
  righe.find((r) => r.testo === 'DETERSIVO PIATTI').ignora = true;
  const petto = righe.find((r) => r.testo === 'PETTO POLLO FETTE');
  assert.match(cosaManca(petto), /quantità/, 'senza formato né pezzo noto la quantità si chiede');
  petto.grammiPezzo = 400; // risposta dell'utente
  const nuovo = applicaScontrino({ righe, spesa, lista, dispensa: [{ alimentoId: 'banana', grammi: 100 }], memoria: null, oggi: '2026-12-01', totale: 19.38 });
  assert.deepEqual(righe.filter((r) => cosaManca(r)), [], 'tutte le righe del campione sono complete');
  assert.deepEqual(new Set(nuovo.spesa.spuntati), new Set(['banana', 'uovo', 'm-1']));
  assert.equal(nuovo.spesa.totaleScontrini, 24.38);
  const disp = Object.fromEntries(nuovo.dispensa.map((d) => [d.alimentoId, d.grammi]));
  assert.equal(disp.banana, 632, 'si somma a ciò che c\'era (100 + 532 g letti)');
  assert.equal(disp.uovo, 55, 'una riga, un pezzo da 55 g: "6 PZ" è nella descrizione, non la quantità letta');
  assert.ok(disp['petto-pollo'] > 0 && disp['latte-scremato'] === 1000, 'anche ciò che non era in lista va in dispensa');
  assert.equal(disp.pomodorini, 412);
  assert.ok(!('detersivo' in disp));
  assert.ok(nuovo.riepilogo.fuoriLista >= 4);
  assert.equal(nuovo.riepilogo.ignorate, 1);
  assert.ok(nuovo.spesa.daScontrino.includes('banana'));
  // memoria: la seconda volta lo stesso scontrino non ha nulla da chiedere
  const seconda = preparaRighe(analizzaScontrino(SCONTRINO).righe, { alimenti, memoria: nuovo.memoria });
  assert.ok(seconda.every((r) => r.stato === 'riconosciuta'), 'tutte riconosciute');
  assert.deepEqual(seconda.filter((r) => cosaManca(r)), []);
  assert.deepEqual(seconda.map((r) => [r.alimentoId, r.ignora]), righe.map((r) => [r.alimentoId, r.ignora]));
  // input non mutati
  assert.deepEqual(spesa.spuntati, []);
  assert.equal(spesa.totaleScontrini, 5);
});

test('applicaScontrino: "Metti in dispensa" spento non aggiunge ma segna come presa; senza totale non cambia nulla', () => {
  const righe = preparaRighe(analizzaScontrino('BANANE 1,00\nTOTALE 1,00').righe, { alimenti });
  righe[0].metti = false;
  const n = applicaScontrino({ righe, spesa: { spuntati: [], vociManuali: [] }, lista: { reparti: [{ voci: [{ alimentoId: 'banana', grammi: 300 }] }] }, dispensa: [], memoria: null, oggi: '2026-12-01', totale: null });
  assert.deepEqual(n.dispensa, []);
  assert.deepEqual(n.spesa.spuntati, ['banana']);
  assert.equal(n.spesa.totaleScontrini, 0);
  assert.deepEqual(n.spesa.daScontrino, []);
});

test('backup: la memoria è una chiave di dati valida e un backup senza la chiave resta valido', async () => {
  const { validaDati } = await import('../../app/nucleo/migrazioni.js');
  const m = registraInMemoria(null, [{ chiave: 'latte', testo: 'LATTE', alimentoId: 'latte-scremato', grammiPezzo: 1000 }], '2026-12-01');
  const ok = validaDati({ scontrinoMemoria: m, dispensa: [] });
  assert.deepEqual(ok.scartate, []);
  assert.deepEqual(ok.validi.scontrinoMemoria, m);
  assert.deepEqual(validaDati({ dispensa: [] }).scartate, []);
  assert.equal(validaDati({ scontrinoMemoria: 'no' }).scartate.length, 1, 'un valore che non è un oggetto si scarta');
  assert.deepEqual(leggiMemoria(ok.validi.scontrinoMemoria), m);
});

test('chiave: il peso o il prezzo sulla riga non cambiano il prodotto', () => {
  assert.equal(chiaveRiga('PETTO POLLO 0,450 KG 5,40'), chiaveRiga('PETTO POLLO 0,620 KG 7,44'));
  assert.equal(chiaveRiga('PETTO POLLO 0,450 KG'), 'petto pollo');
  assert.equal(chiaveRiga('YOGURT 2 x 1,19'), 'yogurt');
  assert.equal(chiaveRiga('LATTE PARZ SCREM 1L'), 'latte parz screm 1l', 'il formato resta nella chiave');
});

test('memoria: le chiavi salvate con il peso dentro si ricalcolano dal testo', () => {
  const vecchia = { versione: 1, righe: [{ chiave: 'petto pollo 0 450 kg', testo: 'PETTO POLLO 0,450 KG', alimentoId: 'petto-pollo', grammiPezzo: null }] };
  assert.equal(cercaInMemoria(vecchia, chiaveRiga('PETTO POLLO 0,620 KG'))?.alimentoId, 'petto-pollo');
});

test('peso sulla stessa riga: è la quantità acquistata e non i grammi per pezzo', () => {
  const r = analizzaScontrino('BANANE 1,2 KG 2,40\nTOTALE 2,40').righe[0];
  assert.equal(r.pesoGrammi, 1200);
  assert.equal(r.formatoGrammi, null);
  assert.equal(r.chiave, 'banane');
  const righe = preparaRighe([r], { alimenti });
  righe[0].alimentoId = 'banana'; righe[0].grammiPezzo = 1200;
  const n = applicaScontrino({ righe, spesa: { spuntati: [], vociManuali: [] }, dispensa: [], memoria: null, oggi: '2026-12-01' });
  assert.equal(n.memoria.righe[0].alimentoId, 'banana');
  assert.equal(n.memoria.righe[0].grammiPezzo, null);
});
