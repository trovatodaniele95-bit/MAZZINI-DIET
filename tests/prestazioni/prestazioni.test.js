// Prestazioni con 12 mesi di dati (F26): tempo delle operazioni principali e dimensione dei dati salvati.
// Le soglie sono larghe (CI lenta, telefono ≈ 4–10 volte più lento): servono a intercettare un'esplosione, non a misurare al millisecondo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generaDati } from './dati-12-mesi.js';
import { catalogoReale } from '../integrazione/aiuti.js';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';
import { vistaGiorno } from '../../app/oggi/diario.js';
import { medieSettimanali } from '../../app/salute/medie.js';
import { suggerisciAggiustamento } from '../../app/salute/aggiustamento.js';
import { costruisciDatiPrompt } from '../../app/claude/dati.js';
import { oggiISO, aggiungiGiorni } from '../../app/nucleo/date.js';
import { validaDati, migra } from '../../app/nucleo/migrazioni.js';

const OGGI = '2026-11-30';
const dati = generaDati(OGGI, 365);
const catalogo = catalogoReale();

/** Misura il tempo mediano in ms su `n` ripetizioni. */
function tempo(fn, n = 5) {
  const t = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); fn(); t.push(performance.now() - a); }
  return t.sort((x, y) => x - y)[Math.floor(n / 2)];
}

function storeCarico() {
  const s = creaStore({ backend: backendMemoria() });
  s.scrivi('diario', dati.diario);
  s.scrivi('misure', dati.misure);
  s.scrivi('allenamenti', dati.allenamenti);
  s.scrivi('acqua', dati.acqua);
  s.scrivi('impostazioni', { tema: 'auto', dataInizioPiano: aggiungiGiorni(OGGI, -364), aggiustamentoKcal: 0 });
  return s;
}

test('i 12 mesi di dati sono completi e di dimensione contenuta (ben sotto la quota di localStorage)', () => {
  assert.equal(Object.keys(dati.diario).length, 365);
  assert.equal(Object.keys(dati.misure.giorni).length, 365);
  const s = storeCarico();
  const byte = s.byteUsati();
  // Quota di localStorage su iPhone: circa 5 MB (UTF-16). Un anno deve restare entro il 25%.
  assert.ok(byte < 1.25 * 1024 * 1024, `byte usati: ${byte}`);
  const backup = JSON.stringify(s.esporta());
  assert.ok(backup.length < 700_000, `backup: ${backup.length} caratteri`);
});

test('vistaGiorno su un giorno di un anno di dati: pochi millisecondi', () => {
  const ms = tempo(() => vistaGiorno(catalogo, dati.diario, OGGI, { aggiustamentoKcal: 0 }), 20);
  assert.ok(ms < 50, `vistaGiorno: ${ms.toFixed(2)} ms`);
  const tutti = tempo(() => { for (let i = 0; i < 30; i++) vistaGiorno(catalogo, dati.diario, aggiungiGiorni(OGGI, -i)); }, 3);
  assert.ok(tutti < 500, `30 giorni di vistaGiorno: ${tutti.toFixed(1)} ms`);
});

test('medieSettimanali, suggerisciAggiustamento e costruisciDatiPrompt su 365 giorni', () => {
  const m = tempo(() => medieSettimanali(dati.misure, 'peso'));
  assert.ok(m < 100, `medieSettimanali: ${m.toFixed(2)} ms`);
  const a = tempo(() => suggerisciAggiustamento(dati.misure, { oggi: OGGI, dataInizioPiano: aggiungiGiorni(OGGI, -364) }));
  assert.ok(a < 100, `suggerisciAggiustamento: ${a.toFixed(2)} ms`);
  const p = tempo(() => costruisciDatiPrompt({ catalogo, oggi: OGGI, diario: dati.diario, misure: dati.misure, profilo: {}, impostazioni: {}, domanda: '' }));
  assert.ok(p < 300, `costruisciDatiPrompt: ${p.toFixed(2)} ms`);
});

test('store: leggere e scrivere il diario di un anno, esportare e importare', () => {
  const s = storeCarico();
  const l = tempo(() => s.leggi('diario', {}), 10);
  assert.ok(l < 100, `leggi(diario): ${l.toFixed(2)} ms`);
  const w = tempo(() => s.scrivi('diario', dati.diario), 10);
  assert.ok(w < 100, `scrivi(diario): ${w.toFixed(2)} ms`);
  const e = tempo(() => s.esporta(), 5);
  assert.ok(e < 200, `esporta: ${e.toFixed(2)} ms`);
  const backup = JSON.parse(JSON.stringify(s.esporta()));
  const altro = creaStore({ backend: backendMemoria() });
  const i = tempo(() => altro.importa(backup), 3);
  assert.ok(i < 400, `importa: ${i.toFixed(2)} ms`);
  assert.deepEqual(altro.leggi('diario'), dati.diario);
});

test('validazione e migrazione di un anno di dati: veloci e senza perdere giornate', () => {
  const v = tempo(() => validaDati({ diario: dati.diario, misure: dati.misure, allenamenti: dati.allenamenti, acqua: dati.acqua }), 5);
  assert.ok(v < 100, `validaDati: ${v.toFixed(2)} ms`);
  const r = validaDati({ diario: dati.diario, misure: dati.misure, acqua: dati.acqua });
  assert.equal(r.ripuliti, 0);
  assert.equal(r.scartate.length, 0);
  const mig = tempo(() => migra({ diario: dati.diario, misure: dati.misure }, 1), 3);
  assert.ok(mig < 200, `migra: ${mig.toFixed(2)} ms`);
});

test('la data di oggi in formato ISO è coerente con i dati generati', () => {
  assert.match(oggiISO(), /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(dati.diario[OGGI]);
  assert.ok(dati.diario[aggiungiGiorni(OGGI, -364)]);
});
