// Aiuti per i test di integrazione (Tappa 8): caricano i dati REALI di app/dati/ con fs.
// Non è un file di test (non finisce in .test.js): lo importano gli altri file della cartella.
import { readFileSync } from 'node:fs';
import { creaCatalogo, FILE_RICETTE } from '../../app/nucleo/dati.js';

const RADICE = new URL('../../', import.meta.url);

/** Legge un JSON a partire dalla radice del repository. */
export function leggiJSON(percorso) {
  return JSON.parse(readFileSync(new URL(percorso, RADICE), 'utf8'));
}

/** Legge un file di testo a partire dalla radice del repository. */
export function leggiTesto(percorso) {
  return readFileSync(new URL(percorso, RADICE), 'utf8');
}

/** Ricette di base (tutti i file di FILE_RICETTE). */
export function ricetteReali() {
  return FILE_RICETTE.flatMap((f) => leggiJSON(`app/dati/${f}`));
}

/** Catalogo costruito come nell'app, con le ricette dell'utente facoltative ({aggiunte, modificate, nascoste}). */
export function catalogoReale(ricetteUtente) {
  return creaCatalogo({
    alimenti: leggiJSON('app/dati/alimenti.json'),
    reparti: leggiJSON('app/dati/reparti.json'),
    piano: leggiJSON('app/dati/piano.json'),
    menu: leggiJSON('app/dati/menu.json'),
    ricette: ricetteReali(),
  }, ricetteUtente);
}

/** true se tutti i nutrienti sono numeri finiti e non negativi. */
export function nutrientiValidi(n) {
  return ['kcal', 'proteine', 'carboidrati', 'grassi', 'fibre'].every((k) => Number.isFinite(n[k]) && n[k] >= 0);
}
