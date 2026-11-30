// Opzioni di vistaGiorno per il riassunto Claude e per Progressi: le stesse di Oggi (app/oggi/opzioni.js),
// costruite da valori già letti dallo store invece che dallo store stesso (funzione pura).
import { opzioniVista } from '../oggi/opzioni.js';

/**
 * opzioniVistaDaStore(valori, quando) → opzioni di vistaGiorno.
 * valori = { impostazioni, mantenimento, pianoSettimana, giorniOnAbituali }: chiavi dello store, come le legge Oggi.
 * Una chiave assente (undefined) vale come nello store vuoto: stessi valori predefiniti di Oggi.
 */
export function opzioniVistaDaStore(valori = {}, quando) {
  const store = { leggi: (chiave, predefinito) => (valori[chiave] === undefined ? predefinito : valori[chiave]) };
  return opzioniVista(store, quando);
}
