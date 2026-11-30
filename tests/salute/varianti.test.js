// Varianti reali che il Comando rapido "Mazzini Salute" può produrre (SPEC §4.7, §5.7). Solo valori inventati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { importaSalute, analizzaSalute, unisciMisure } from '../../app/salute/importa.js';

const campione = (o) => ({ tipo: 'peso', valore: '70', unita: 'kg', inizio: '2026-11-28T07:12:00+01:00', fine: '2026-11-28T07:12:00+01:00', fonte: 'Scale Up', ...o });
const giorno = (campioni, opz, g = '2026-11-28') => importaSalute(JSON.stringify({ campioni }), opz).giorni[g];

test('numeri: virgola decimale, stringhe con unità, migliaia', () => {
  assert.equal(giorno([campione({ valore: '82,4' })]).peso, 82.4);
  assert.equal(giorno([campione({ valore: '82,4 kg', unita: '' })]).peso, 82.4);
  assert.equal(giorno([campione({ valore: ' 82.4kg ', unita: '' })]).peso, 82.4);
  const passi = (valore) => giorno([campione({ tipo: 'passi', valore, unita: 'conteggio', fonte: 'Fitbit' })]).passi;
  assert.equal(passi('8.432'), 8432);
  assert.equal(passi('8 432'), 8432);
  assert.equal(passi('8,432'), 8432);
  assert.equal(passi('1.234,0'), 1234);
  assert.equal(passi('8432 passi'), 8432);
});

test('unità del peso: kg, g, lb (anche nel testo del valore)', () => {
  assert.equal(giorno([campione({ valore: '82400', unita: 'g' })]).peso, 82.4);
  assert.equal(giorno([campione({ valore: '82,4 kg', unita: 'lb' })]).peso, 82.4); // vince l'unità nel testo
  assert.equal(giorno([campione({ valore: '180 lb', unita: '' })]).peso, 81.65);
  assert.equal(giorno([campione({ valore: 180, unita: 'lbs' })]).peso, 81.65);
  assert.equal(giorno([campione({ valore: '0 kg' })]), undefined); // peso nullo: scartato
});

test('massa grassa: 0,18, "18", "18 %", 0.185', () => {
  const g = (valore, unita = '%') => giorno([campione({ tipo: 'massaGrassa', valore, unita })]).massaGrassa;
  assert.equal(g('0,18'), 18);
  assert.equal(g('18'), 18);
  assert.equal(g('18 %', ''), 18);
  assert.equal(g(0.185), 18.5);
  assert.equal(g('18,4'), 18.4);
});

test('energia in kJ (anche nel testo) e kcal', () => {
  const e = (valore, unita) => giorno([campione({ tipo: 'energiaAttiva', valore, unita, fonte: 'Fitbit' })]).energiaAttiva;
  assert.equal(e('2092', 'kJ'), 500);
  assert.equal(e('2092 kJ', ''), 500);
  assert.equal(e('500,4 kcal', ''), 500);
});

test('date: ISO senza secondi, con secondi, senza fuso, con Z, con spazio, solo giorno', () => {
  const ts = (inizio) => giorno([campione({ inizio, fine: inizio })]);
  assert.equal(ts('2026-11-28T07:12').pesoTs, '2026-11-28T07:12');
  assert.equal(ts('2026-11-28T07:12:30').peso, 70);
  assert.equal(ts('2026-11-28T07:12:00Z').pesoTs, '2026-11-28T07:12:00Z');
  assert.equal(ts('2026-11-28T07:12:00+0100').pesoTs, '2026-11-28T07:12:00+01:00');
  assert.equal(ts('2026-11-28T07:12:00.000+01:00').peso, 70);
  assert.equal(ts('2026-11-28 07:12:00').pesoTs, '2026-11-28T07:12:00');
  assert.equal(ts('2026-11-28').pesoTs, '2026-11-28T00:00');
});

test('date: formato italiano breve (28/11/2026, 28/11/26, con virgola e "alle")', () => {
  for (const inizio of ['28/11/2026, 07:12', '28/11/26 07:12', '28/11/2026 07:12:00', '28/11/2026 alle 07:12', '28.11.2026 07.12', '28/11/2026']) {
    const m = giorno([campione({ inizio, fine: inizio })]);
    assert.equal(m.peso, 70, inizio);
  }
  assert.equal(giorno([campione({ inizio: '28/11/2026, 07:12', fine: '28/11/2026, 07:12' })]).pesoTs, '2026-11-28T07:12');
  const r = importaSalute(JSON.stringify([campione({ inizio: '31/02/2026', fine: '31/02/2026' }), campione({ inizio: '28/13/2026', fine: '28/13/2026' })]));
  assert.deepStrictEqual(r, { giorni: {}, scartati: 2 });
});

test('data mancante o non riconosciuta: scartata con motivo', () => {
  const r = analizzaSalute(JSON.stringify([campione({ inizio: 'ieri mattina' }), campione({ valore: 'abc' }), campione({ tipo: 'altezza' }), 'x', campione()]));
  assert.equal(r.scartati, 4);
  assert.deepStrictEqual(r.motivi, { data: 1, valore: 1, tipo: 1, forma: 1 });
  assert.equal(Object.keys(r.giorni).length, 1);
});

test('"fine" mancante per un peso: usa "inizio"', () => {
  const c = campione();
  delete c.fine;
  assert.equal(giorno([c]).peso, 70);
});

test('tipo con maiuscole diverse', () => {
  assert.equal(giorno([campione({ tipo: 'Peso' })]).peso, 70);
  assert.equal(giorno([campione({ tipo: 'massa_grassa', valore: '0,2' })]).massaGrassa, 20);
});

test('fonte: nomi diversi (Fitbit, Google Fit, Google Health) e chiave "sorgente"/"origine"', () => {
  const passi = (fonte, extra = {}) => giorno([campione({ tipo: 'passi', valore: '1000', unita: 'conteggio', fonte, ...extra })])?.passi;
  assert.equal(passi('Fitbit'), 1000);
  assert.equal(passi('Google Fit'), 1000);
  assert.equal(passi('Google Health'), 1000);
  assert.equal(passi('FITBIT'), 1000);
  assert.equal(passi('Fitdays'), undefined); // bilancia: non è una fonte attività
  assert.equal(passi('Scale Up'), undefined);
  assert.equal(passi(undefined, { fonte: undefined, sorgente: 'Fitbit' }), 1000);
  assert.equal(passi(undefined, { fonte: undefined, origine: 'Google Health' }), 1000);
  // la fonte attiva è configurabile
  assert.equal(giorno([campione({ tipo: 'passi', valore: '1000', fonte: 'Garmin Connect' })], { fontiAttivita: ['garmin'] }).passi, 1000);
});

test('fonte non attiva: i campioni sono ignorati e segnalati (non scartati)', () => {
  const r = analizzaSalute(JSON.stringify([campione({ tipo: 'passi', valore: '900', fonte: 'iPhone di Prova' })]));
  assert.deepStrictEqual(r.giorni, {});
  assert.equal(r.scartati, 0);
  assert.deepStrictEqual(r.ignorati, { n: 1, fonti: ['iPhone di Prova'] });
});

test('fonte vuota: usata per attività e sonno solo se non c\'è la fonte attiva nello stesso giorno', () => {
  const senza = campione({ tipo: 'passi', valore: '700', fonte: '' });
  const conFonte = campione({ tipo: 'passi', valore: '1000', fonte: 'Fitbit' });
  assert.equal(giorno([senza]).passi, 700);
  assert.equal(giorno([senza, conFonte]).passi, 1000);
  const r = analizzaSalute(JSON.stringify([senza]));
  assert.equal(r.senzaFonte, 1);
  // peso: qualunque fonte, anche vuota
  assert.equal(giorno([campione({ fonte: '' })]).peso, 70);
  // sonno senza fonte
  const sonno = campione({ tipo: 'sonno', valore: 'Core', inizio: '2026-11-27T23:00:00+01:00', fine: '2026-11-28T06:00:00+01:00', fonte: '' });
  assert.equal(giorno([sonno]).sonnoMin, 420);
  assert.equal(giorno([sonno, { ...sonno, fonte: 'Fitbit', fine: '2026-11-28T05:00:00+01:00' }]).sonnoMin, 360);
});

test('sonno: categorie italiane e inglesi, fasi di veglia/letto escluse, intervalli uniti', () => {
  const s = (valore, inizio, fine) => campione({ tipo: 'sonno', valore, inizio: `2026-11-28T${inizio}:00+01:00`, fine: `2026-11-28T${fine}:00+01:00`, fonte: 'Fitbit' });
  const r = giorno([
    s('In letto', '00:00', '08:00'), s('Sveglio', '03:00', '03:10'), s('Awake', '04:00', '04:05'), s('InBed', '00:00', '08:00'),
    s('Core', '00:30', '03:00'), s('Profondo', '02:00', '04:00'), s('REM', '04:00', '05:00'), s('Addormentato', '06:00', '07:00'),
    s('AsleepCore', '07:00', '07:30'),
  ]);
  assert.equal(r.sonnoMin, 4 * 60 + 30 + 60 + 30); // 00:30–05:00 + 06:00–07:30
});

test('sonno: valori numerici di HealthKit (0 in letto, 2 sveglio, 3-5 fasi)', () => {
  const s = (valore, inizio, fine) => campione({ tipo: 'sonno', valore, inizio: `2026-11-28T${inizio}:00+01:00`, fine: `2026-11-28T${fine}:00+01:00`, fonte: 'Fitbit' });
  assert.equal(giorno([s(0, '00:00', '08:00'), s(2, '03:00', '03:10'), s(3, '00:30', '02:30'), s(5, '02:30', '03:30')]).sonnoMin, 180);
});

test('sonno: durata al posto della fine ("7 h 30 min", "7:30", "450", "7,5 ore")', () => {
  for (const durata of ['7 h 30 min', '7:30', 450, '450 min', '7,5 ore', '7 ore 30 minuti']) {
    const c = campione({ tipo: 'sonno', valore: 'Core', inizio: '2026-11-28T00:00:00+01:00', fine: '2026-11-28T00:00:00+01:00', fonte: 'Fitbit', durata });
    assert.equal(giorno([c]).sonnoMin, 450, String(durata));
  }
  const senzaFine = campione({ tipo: 'sonno', valore: 'Core', inizio: '2026-11-28T00:00:00+01:00', fonte: 'Fitbit', durata: '90 min' });
  delete senzaFine.fine;
  assert.equal(giorno([senzaFine]).sonnoMin, 90);
});

test('sonno: fine prima dell\'inizio scartata', () => {
  const c = campione({ tipo: 'sonno', valore: 'Core', inizio: '2026-11-28T08:00:00+01:00', fine: '2026-11-28T07:00:00+01:00', fonte: 'Fitbit' });
  const r = analizzaSalute(JSON.stringify([c]));
  assert.equal(r.scartati, 1);
  assert.deepStrictEqual(r.motivi, { intervallo: 1 });
});

test('campioni duplicati: contati una volta sola', () => {
  const p = campione({ tipo: 'passi', valore: '1000', unita: 'conteggio', fonte: 'Fitbit', inizio: '2026-11-28T09:00:00+01:00', fine: '2026-11-28T10:00:00+01:00' });
  const r = analizzaSalute(JSON.stringify([p, { ...p }, { ...p, valore: 1000 }, { ...p, inizio: '2026-11-28T09:00+01:00', fine: '2026-11-28T10:00+01:00' }]));
  assert.equal(r.giorni['2026-11-28'].passi, 1000);
  assert.equal(r.duplicati, 3);
  const s = campione({ tipo: 'sonno', valore: 'Core', inizio: '2026-11-28T00:00:00+01:00', fine: '2026-11-28T06:00:00+01:00', fonte: 'Fitbit' });
  const r2 = analizzaSalute(JSON.stringify([s, s]));
  assert.equal(r2.giorni['2026-11-28'].sonnoMin, 360);
  assert.equal(r2.duplicati, 1);
  // due passi diversi con stesso valore ma orari diversi restano distinti
  const r3 = analizzaSalute(JSON.stringify([p, { ...p, inizio: '2026-11-28T11:00:00+01:00', fine: '2026-11-28T12:00:00+01:00' }]));
  assert.equal(r3.giorni['2026-11-28'].passi, 2000);
});

test('testo: virgola finale prima di "]" e "}"', () => {
  const c = JSON.stringify(campione());
  assert.equal(importaSalute(`{"campioni":[${c},]}`).giorni['2026-11-28'].peso, 70);
  assert.equal(importaSalute(`{"campioni":[${c},],}`).giorni['2026-11-28'].peso, 70);
  assert.equal(importaSalute(`[${c} , ]`).giorni['2026-11-28'].peso, 70);
});

test('testo: virgole in eccesso dai blocchi vuoti (",,", "[,", ",,]")', () => {
  const c = JSON.stringify(campione());
  assert.equal(importaSalute(`{"campioni":[,,${c},,${c},,]}`).giorni['2026-11-28'].peso, 70);
});

test('testo: oggetti senza virgola, spazi e a capo ovunque, a capo dentro i valori', () => {
  const c = JSON.stringify(campione());
  const r = importaSalute(`  \n{"formato":"mazzini-salute",\n "versione":1,\n"campioni":[\n${c}\n${c.replace('70', '71')}\n]\n}\n\n`);
  assert.equal(Object.keys(r.giorni).length, 1);
  assert.equal(importaSalute('{"campioni":[{"tipo":"peso","valore":"70\n","unita":"kg","inizio":"2026-11-28T07:12","fine":"2026-11-28T07:12","fonte":"x"}]}').giorni['2026-11-28'].peso, 70);
});

test('testo: JSON avvolto da altro testo (notifica, virgolette tipografiche, righe prima e dopo)', () => {
  const c = JSON.stringify(campione());
  const involucro = `{"formato":"mazzini-salute","versione":1,"campioni":[${c}]}`;
  assert.equal(importaSalute(`Dati Salute:\n${involucro}\nFine.`).giorni['2026-11-28'].peso, 70);
  assert.equal(importaSalute(`Ecco [fatto] ${involucro}`).giorni['2026-11-28'].peso, 70);
  assert.equal(importaSalute(`Ecco i dati: [${c}] grazie`).giorni['2026-11-28'].peso, 70);
  assert.equal(importaSalute(`Dati ${c}`).giorni['2026-11-28'].peso, 70); // un solo campione
  assert.equal(importaSalute(involucro.replace(/"/g, (m, i) => (i % 2 ? '”' : '“'))).giorni['2026-11-28'].peso, 70); // virgolette tipografiche
});

test('testo: il frammento arriva codificato (%7B…)', () => {
  const c = JSON.stringify({ campioni: [campione()] });
  assert.equal(importaSalute(encodeURIComponent(c)).giorni['2026-11-28'].peso, 70);
});

test('testo: valore numerico con virgola senza virgolette', () => {
  const t = '{"campioni":[{"tipo":"peso","valore":82,4,"unita":"kg","inizio":"2026-11-28T07:12","fine":"2026-11-28T07:12","fonte":"x"}]}';
  assert.equal(importaSalute(t).giorni['2026-11-28'].peso, 82.4);
});

test('messaggi d\'errore chiari in italiano', () => {
  assert.throws(() => importaSalute(''), /vuoto/);
  assert.throws(() => importaSalute('Ciao a tutti'), /JSON valido/);
  assert.throws(() => importaSalute('{"campioni":[{"tipo":"peso"'), /interrotto/);
  assert.throws(() => importaSalute('{"campioni":[]}'), /vuoto.*Salute/);
  assert.throws(() => importaSalute('[]'), /vuoto/);
  assert.throws(() => importaSalute('{"formato":"x","campioni":5}'), /campioni/);
  assert.throws(() => importaSalute('42'), /campioni/);
});

test('unisciMisure: il timestamp canonico dei formati italiani si confronta correttamente', () => {
  const es = { giorni: { '2026-11-28': { peso: 71, pesoTs: '2026-11-28T09:00:00' } } };
  const imp = importaSalute(JSON.stringify([campione({ inizio: '28/11/2026 07:12', fine: '28/11/2026 07:12', valore: '70' })]));
  assert.equal(unisciMisure(es, imp).giorni['2026-11-28'].peso, 71);
});
