// Scorciatoie di selezione dei giorni (U18) e aggancio alla settimana pianificata (F13a). Modulo puro.
import { aggiungiGiorni, giornoSettimana, GIORNI } from '../nucleo/date.js';
import { pastiDiGiorniInteri } from './genera.js';
import { selezioneSpesaDaPiano } from '../piano/settimana.js';

/** Scorciatoie offerte in cima a "Pasti". `giorni` = quanti giorni coprono a partire da oggi. */
export const SCORCIATOIE = [
  { id: 'prossimi3', etichetta: 'Prossimi 3 giorni' },
  { id: 'domenica', etichetta: 'Fino a domenica' },
  { id: 'settimana', etichetta: 'Tutta la settimana' },
];

/** Date (AAAA-MM-GG) coperte da una scorciatoia a partire da `oggi`. Ogni giorno della settimana compare al massimo una volta. */
export function dateScorciatoia(oggi, id) {
  const n = id === 'prossimi3' ? 3 : id === 'settimana' ? 7 : id === 'domenica' ? 7 - GIORNI.indexOf(giornoSettimana(oggi)) : 0;
  return Array.from({ length: n }, (_, i) => aggiungiGiorni(oggi, i));
}

/**
 * Tipo (ON/OFF) previsto per una data, dal più al meno affidabile: tipo scelto nel diario, tipo nel piano della
 * settimana, giorno ON abituale (`giorniOnAbituali`, 7 booleani lunedì → domenica), altrimenti OFF.
 */
export function tipoPrevisto(dataISO, { diario = {}, pianoSettimana = {}, giorniOnAbituali = null } = {}) {
  const d = diario?.[dataISO]?.tipo;
  if (d === 'ON' || d === 'OFF') return d;
  const p = pianoSettimana?.[dataISO]?.tipo;
  if (p === 'ON' || p === 'OFF') return p;
  return Array.isArray(giorniOnAbituali) && giorniOnAbituali[GIORNI.indexOf(giornoSettimana(dataISO))] === true ? 'ON' : 'OFF';
}

/**
 * Selezione "giorno intero" (opzione A o B del menù) per le date indicate, col tipo di ciascuna.
 * → { pasti: [{giorno, pasto, ricettaId}], tipi: {giorno: 'ON'|'OFF'} }
 */
export function selezioneDaDate(catalogo, date, tipoDi, opzione = 0) {
  const tipi = {};
  const giorni = [];
  for (const d of date) {
    const g = giornoSettimana(d);
    if (giorni.includes(g)) continue;
    giorni.push(g);
    tipi[g] = tipoDi(d);
  }
  return { pasti: pastiDiGiorniInteri(catalogo, giorni, opzione), tipi };
}

/**
 * Spesa "dalla settimana" (F13a): usa il piano della settimana (app/piano/settimana.js). Restituisce { pasti, tipi } oppure null
 * se nessuna delle date ha pasti pianificati (l'opzione resta allora nascosta).
 */
export function pastiDaSettimana({ catalogo, pianoSettimana = {}, giorniOnAbituali = null, date = [] } = {}) {
  if (!catalogo?.menu || !date.some((d) => pianoSettimana?.[d])) return null;
  const r = selezioneSpesaDaPiano(pianoSettimana, catalogo.menu, date, { giorniOnAbituali });
  return r.pasti.length ? r : null;
}
