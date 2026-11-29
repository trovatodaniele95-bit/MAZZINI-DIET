import { SCHERMATE, SCHERMATA_PREDEFINITA } from './registro.js';

/**
 * Analizza il frammento dell'URL. Pura. I parametri NON sono decodificati.
 * '' | '#' | '#/' → oggi; '#/ricette/primi-x' → {ricette, ['primi-x']}; schermata sconosciuta → oggi.
 */
export function analizzaRotta(hash = '') {
  const pulito = String(hash).replace(/^#\/?/, '');
  const [schermata, ...parametri] = pulito.split('/').filter((p) => p !== '');
  if (!schermata || !SCHERMATE.some((s) => s.id === schermata)) {
    return { schermata: SCHERMATA_PREDEFINITA, parametri: [] };
  }
  return { schermata, parametri };
}

/** Unica funzione con effetti: imposta il frammento (es. naviga('ricette/primi-x')). */
export function naviga(percorso) {
  const p = String(percorso).replace(/^#?\/?/, '');
  globalThis.location.hash = `#/${p}`;
}
