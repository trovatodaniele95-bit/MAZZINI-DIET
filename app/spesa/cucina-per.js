// "Cucina per N" (F12, W19): grammi totali da pesare in pentola per la persona principale e gli ospiti della Spesa. Modulo puro.
// Stesso criterio di `generaSpesa`: la persona principale mangia la porzione mostrata (con l'eventuale adeguamento di Oggi) per il suo
// fattore, le altre i grammi del piano per il loro fattore. Le porzioni individuali restano quelle del piano.
import { arrotonda } from '../nutrizione/calcolo.js';
import { fattorePersona, PERSONE_PREDEFINITE } from './genera.js';
import { ospitiMassimiSelezione } from './dalpiano.js';
import { oggiISO } from '../nucleo/date.js';

const grammiTotali = (x) => (x < 10 ? arrotonda(x, 1) : arrotonda(x, 0));

/**
 * Persone attive: la principale più tanti ospiti (porzione ×1) quanti ne ha il pasto più affollato dei giorni scelti nella Spesa (ospiti programmati nella Settimana).
 * Senza ospiti c'è solo la principale (il pulsante "Cucina per N" non compare).
 */
export function personeAttive(store) {
  const tutte = store.leggi('persone', PERSONE_PREDEFINITE);
  const persone = Array.isArray(tutte) && tutte.length ? tutte : PERSONE_PREDEFINITE;
  const principale = persone.find((p) => p.principale) ?? persone[0];
  const ospiti = ospitiMassimiSelezione(store, oggiISO());
  return [principale, ...Array.from({ length: ospiti }, (_, i) => ({ id: `ospite-${i + 1}`, nome: `Ospite ${i + 1}`, principale: false, fattore: 1 }))];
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
