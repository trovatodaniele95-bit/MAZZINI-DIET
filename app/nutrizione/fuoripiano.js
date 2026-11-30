// Voci "fuori piano" (G1): cibi mangiati in un pasto che non fanno parte del piano. Modulo puro.
// Si salvano come extra del giorno con `slot` (il pasto a cui appartengono) e `origine: 'fuori-piano'`, così
// totali, dispensa e statistiche li contano già; la vista del giorno li somma al pasto (vistaGiorno).
const num = (x) => { const n = Number(String(x ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };

export const ORIGINE_FUORI_PIANO = 'fuori-piano';
export const SLOT_FUORI_PIANO = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];

/**
 * Costruisce l'extra fuori piano di un pasto: { id, nome, origine: 'fuori-piano', slot, voci }.
 * `voci`: [{ alimentoId, grammi }] (alimento del database, "mio" o ingredienti di una ricetta);
 * oppure `stima`: { kcal, proteine?, carboidrati?, grassi? } per una voce rapida scritta a mano.
 * Lancia Error se mancano nome, quantità o kcal.
 */
export function extraFuoriPiano(slot, { id = 'p' + Date.now().toString(36), nome, voci = null, stima = null } = {}) {
  if (!SLOT_FUORI_PIANO.includes(slot)) throw new Error('Pasto sconosciuto: ' + slot);
  const titolo = String(nome ?? '').trim();
  if (!titolo) throw new Error('Scrivi un nome.');
  const base = { id, nome: titolo, origine: ORIGINE_FUORI_PIANO, slot };
  if (stima) {
    const kcal = num(stima.kcal);
    if (!kcal) throw new Error('Inserisci le kcal.');
    return { ...base, voci: [{ diretto: { kcal, proteine: num(stima.proteine), carboidrati: num(stima.carboidrati), grassi: num(stima.grassi), fibre: 0 }, nome: titolo, grammi: 0 }] };
  }
  const buone = (voci ?? []).filter((v) => v.alimentoId && num(v.grammi) > 0).map((v) => ({ alimentoId: v.alimentoId, grammi: num(v.grammi) }));
  if (!buone.length) throw new Error('Inserisci la quantità.');
  return { ...base, voci: buone };
}

/** Voci di una ricetta per una porzione `fattore` (1 = quella del ricettario); "quanto basta" esclusi. */
export function vociRicettaFuoriPiano(vociRicetta, fattore = 1) {
  const f = num(fattore) || 1;
  return vociRicetta.filter((v) => !v.qb && v.grammi > 0).map((v) => ({ alimentoId: v.alimentoId, grammi: Math.round(v.grammi * f * 10) / 10 }));
}
