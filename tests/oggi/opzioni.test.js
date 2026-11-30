// Opzioni di vistaGiorno per data (W1, W2): aggiustamento e mantenimento valgono dalla data in cui sono stati applicati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aggiustamentoAl, opzioniVista, effettoSullePorzioni } from '../../app/oggi/opzioni.js';
import { vistaGiorno } from '../../app/oggi/diario.js';
import { catalogoReale } from '../integrazione/aiuti.js';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';

const imp = (aggiustamentoKcal, storicoAggiustamenti) => ({ aggiustamentoKcal, storicoAggiustamenti });

test('aggiustamentoAl: senza storico vale il valore attuale', () => {
  assert.equal(aggiustamentoAl({ aggiustamentoKcal: 150 }, '2026-11-01'), 150);
  assert.equal(aggiustamentoAl({}, '2026-11-01'), 0);
  assert.equal(aggiustamentoAl(undefined, '2026-11-01'), 0);
});

test('aggiustamentoAl: i giorni prima di "Applica" non cambiano, dal giorno stesso in poi vale', () => {
  const i = imp(150, [{ data: '2026-11-30', codice: 'aumenta', deltaKcal: 150 }]);
  assert.equal(aggiustamentoAl(i, '2026-11-29'), 0);
  assert.equal(aggiustamentoAl(i, '2026-11-30'), 150);
  assert.equal(aggiustamentoAl(i, '2026-12-05'), 150);
});

test('aggiustamentoAl: più modifiche si sommano per data', () => {
  const i = imp(250, [{ data: '2026-11-10', deltaKcal: 150 }, { data: '2026-11-20', deltaKcal: 100 }]);
  assert.equal(aggiustamentoAl(i, '2026-11-05'), 0);
  assert.equal(aggiustamentoAl(i, '2026-11-15'), 150);
  assert.equal(aggiustamentoAl(i, '2026-11-25'), 250);
});

test('aggiustamentoAl: un azzeramento senza traccia non inventa un aggiustamento negativo nel passato', () => {
  const i = imp(0, [{ data: '2026-11-10', deltaKcal: 150 }]);
  assert.equal(aggiustamentoAl(i, '2026-11-05'), 0);
  assert.equal(aggiustamentoAl(i, '2026-11-30'), 0);
});

test('opzioniVista: il mantenimento entra in obiettivo e porzioni solo nei giorni del periodo (W2)', () => {
  const store = creaStore({ backend: backendMemoria() });
  store.scrivi('mantenimento', { inizio: '2026-11-30', fino: '2026-12-02', kcal: 300 });
  const dentro = opzioniVista(store, '2026-12-01');
  const fuori = opzioniVista(store, '2026-12-03');
  assert.equal(dentro.kcalObiettivoExtra, 300);
  assert.equal(dentro.kcalPorzioniExtra, 300);
  assert.equal(fuori.kcalObiettivoExtra, 0);
  assert.equal(fuori.kcalPorzioniExtra, 0);
});

test('W12: con il mantenimento che finisce a metà settimana ogni giorno ha obiettivo e porzioni della propria data', () => {
  const store = creaStore({ backend: backendMemoria() });
  store.scrivi('mantenimento', { inizio: '2026-11-30', fino: '2026-12-02', kcal: 300 }); // lun-mer
  const cat = catalogoReale();
  const vista = (d) => vistaGiorno(cat, {}, d, opzioniVista(store, d));
  const mer = vista('2026-12-02');
  const gio = vista('2026-12-03');
  const senza = vistaGiorno(cat, {}, '2026-12-03', opzioniVista(creaStore({ backend: backendMemoria() }), '2026-12-03'));
  assert.deepEqual(gio.obiettivi.kcal, senza.obiettivi.kcal);
  assert.equal(gio.totali.proiezione.kcal, senza.totali.proiezione.kcal);
  assert.equal(mer.obiettivi.kcal[0] - gio.obiettivi.kcal[0], 300);
});

test('W13: effettoSullePorzioni mostra grammi e kcal della giornata prima e dopo, gli stessi di Oggi', () => {
  const cat = catalogoReale();
  const store = creaStore({ backend: backendMemoria() });
  store.scrivi('pianoSettimana', { '2026-11-30': { pranzo: 'menu-lun-pranzo-a', cena: 'menu-lun-cena-a', tipo: 'OFF', pizza: false } });
  const ef = effettoSullePorzioni(cat, {}, '2026-11-30', opzioniVista(store, '2026-11-30'), 150);
  assert.ok(ef.modifiche.length > 0 && ef.modifiche.every((m) => m.a > m.da));
  assert.ok(ef.kcalA > ef.kcalDa);
  // dopo "Applica" Oggi mostra proprio quei valori
  store.scrivi('impostazioni', { aggiustamentoKcal: 150, storicoAggiustamenti: [{ data: '2026-11-30', codice: 'aumenta', deltaKcal: 150 }] });
  const v = vistaGiorno(cat, {}, '2026-11-30', opzioniVista(store, '2026-11-30'));
  assert.equal(Math.round(v.totali.proiezione.kcal), ef.kcalA);
  for (const m of ef.modifiche) assert.equal(v.pasti.find((p) => p.slot === m.slot).voci.find((x) => x.nome.toLowerCase() === m.nome.toLowerCase()).grammi, m.a);
  // senza variazione non c'è nulla da mostrare
  assert.deepEqual(effettoSullePorzioni(cat, {}, '2026-11-30', opzioniVista(creaStore({ backend: backendMemoria() }), '2026-11-30'), 0).modifiche, []);
});
