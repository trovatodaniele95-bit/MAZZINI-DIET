// "Cucina per N" (F12, W19): grammi totali da pesare in pentola per le persone attive della Spesa. Modulo puro.
// Stesso criterio di `generaSpesa`: la persona principale mangia la porzione mostrata (con l'eventuale adeguamento di Oggi) per il suo
// fattore, le altre i grammi del piano per il loro fattore. Le porzioni individuali restano quelle del piano.
import { arrotonda } from '../nutrizione/calcolo.js';
import { fattorePersona, PERSONE_PREDEFINITE } from './genera.js';

const grammiTotali = (x) => (x < 10 ? arrotonda(x, 1) : arrotonda(x, 0));

/** Persone attive: quelle selezionate nella Spesa (`spesa.selezione.persone`), altrimenti tutte. */
export function personeAttive(store) {
  const tutte = store.leggi('persone', PERSONE_PREDEFINITE);
  const persone = Array.isArray(tutte) && tutte.length ? tutte : PERSONE_PREDEFINITE;
  const sel = store.leggi('spesa', null)?.selezione?.persone;
  const attive = Array.isArray(sel) ? persone.filter((p) => sel.includes(p.id)) : persone;
  return attive.length ? attive : persone;
}

/**
 * cucinaPerPersone(voci, persone, daPiano) → { persone: n, moltiplicatore, voci: [{ alimentoId, grammi, qb }] }
 * `daPiano`: Map alimentoId → grammi del piano senza adeguamento (se manca, si usano i grammi delle voci).
 */
export function cucinaPerPersone(voci, persone, daPiano = new Map()) {
  const principale = persone.find((p) => p.principale);
  const fPrinc = principale ? fattorePersona(principale) : 0;
  const fAltri = persone.reduce((t, p) => t + fattorePersona(p), 0) - fPrinc;
  return {
    persone: persone.length,
    moltiplicatore: arrotonda(fPrinc + fAltri, 2),
    voci: voci.map((v) => (v.qb
      ? { alimentoId: v.alimentoId, grammi: null, qb: true }
      : { alimentoId: v.alimentoId, grammi: grammiTotali(v.grammi * fPrinc + (daPiano.get(v.alimentoId) ?? v.grammi) * fAltri), qb: false })),
  };
}
