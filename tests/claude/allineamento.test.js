// Allineamento dei numeri: riassunto Claude (dati.js) e statistiche di Progressi devono dare per il giorno
// gli stessi totali che mostra Oggi, con piano della settimana, aggiustamento, mantenimento e cena ON.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoReale } from '../integrazione/aiuti.js';
import { vistaGiorno, conStatoTutti } from '../../app/oggi/diario.js';
import { opzioniVista } from '../../app/oggi/opzioni.js';
import { opzioniVistaDaStore } from '../../app/claude/opzioni.js';
import { costruisciDatiPrompt } from '../../app/claude/dati.js';
import { statisticheSettimanali } from '../../app/progressi/statistiche.js';
import { creaStore, backendMemoria } from '../../app/nucleo/store.js';
import { arrotonda, arrotondaNutrienti } from '../../app/nutrizione/calcolo.js';

const cat = catalogoReale();
const LUN = '2026-11-30'; // lunedì: il mantenimento e il piano valgono per questo giorno

/** Valori dello store come li legge Oggi. */
const STORE = {
  impostazioni: { aggiustamentoKcal: 150, cenaON: 'scalata' },
  mantenimento: { inizio: LUN, fino: '2026-12-06', kcal: 300 },
  pianoSettimana: { [LUN]: { pranzo: 'menu-lun-pranzo-b', cena: 'menu-lun-cena-b', tipo: 'ON', pizza: false } },
  giorniOnAbituali: [true, false, false, false, false, false, false],
};

function storeConValori() {
  const store = creaStore({ backend: backendMemoria() });
  for (const [k, v] of Object.entries(STORE)) store.scrivi(k, v);
  return store;
}

/** Giorno completo (tutti i pasti mangiati) così che le statistiche lo contino. */
function diarioCompleto() {
  const slot = vistaGiorno(cat, {}, LUN, opzioniVista(storeConValori(), LUN)).pasti.map((p) => p.slot);
  return conStatoTutti({}, LUN, slot, 'mangiato');
}

test('Oggi, riassunto Claude e Progressi usano gli stessi totali del giorno', () => {
  const store = storeConValori();
  const diario = diarioCompleto();

  // Oggi: come app/oggi/schermata.js (opzioniVista dallo store).
  const vistaOggi = vistaGiorno(cat, diario, LUN, opzioniVista(store, LUN));

  // Riassunto Claude: dati per il prompt, con gli stessi valori dello store.
  const dati = costruisciDatiPrompt({
    catalogo: cat, oggi: LUN, diario, misure: {}, profilo: {}, impostazioni: STORE.impostazioni,
    valori: { mantenimento: STORE.mantenimento, pianoSettimana: STORE.pianoSettimana, giorniOnAbituali: STORE.giorniOnAbituali },
  });
  assert.deepEqual(dati.totaliMangiato, arrotondaNutrienti(vistaOggi.totali.mangiato));
  assert.deepEqual(dati.totaliPrevisto, arrotondaNutrienti(vistaOggi.totali.proiezione));
  assert.deepEqual(dati.obiettivi, vistaOggi.obiettivi);
  assert.equal(dati.tipo, vistaOggi.tipo);

  // Progressi: il giorno completo è l'unico registrato, quindi la media settimanale è il suo totale.
  const opzioni = (d) => opzioniVistaDaStore(STORE, d);
  const [sett] = statisticheSettimanali(cat, diario, { oggi: LUN, settimane: 1, opzioni });
  assert.equal(sett.giorniCompleti, 1);
  assert.equal(sett.medie.kcal, arrotonda(vistaOggi.totali.mangiato.kcal, 0));
  assert.equal(sett.medie.proteine, arrotonda(vistaOggi.totali.mangiato.proteine, 1));
});

test('il vecchio calcolo (solo aggiustamento) si discosta da Oggi: il test lo rileverebbe', () => {
  const diario = diarioCompleto();
  const vistaOggi = vistaGiorno(cat, diario, LUN, opzioniVista(storeConValori(), LUN));
  const vecchia = vistaGiorno(cat, diario, LUN, { aggiustamentoKcal: 150 });
  assert.notEqual(arrotonda(vecchia.totali.mangiato.kcal), arrotonda(vistaOggi.totali.mangiato.kcal));
});

test('opzioniVistaDaStore senza valori coincide con opzioniVista su store vuoto', () => {
  const vuoto = opzioniVista(creaStore({ backend: backendMemoria() }), LUN);
  assert.deepEqual(opzioniVistaDaStore({}, LUN), vuoto);
});
