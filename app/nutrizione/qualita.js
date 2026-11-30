// Controlli di qualità del piatto (F4). Modulo puro. Solo informativi: il piano ammette uno scarto di qualche punto percentuale
// (i piatti del menù reali stanno tra 593 e 810 kcal; vedi docs/analisi/funzioni.md §2).
import { arrotonda, calcolaVoci } from './calcolo.js';

// Incremento del carboidrato A nei giorni ON (docs/piano-sorgente.md tabella A: circa 300 kcal OFF, 405 kcal ON).
const KCAL_A_OFF = 300;
const KCAL_A_ON = 405;
export const TOLLERANZA_KCAL = 0.07;
export const TOLLERANZA_PROTEINE = 0.12;

/**
 * Fascia attesa di un pranzo o di una cena: { kcal: [min, max], proteine: [min, max] }.
 * Giorno ON: il pranzo sale come il carboidrato A (300 → 405 kcal), la cena di 30 g di pane integrale.
 */
export function fasciaPiatto(catalogo, tipo, slot) {
  const r = catalogo.piano.regole;
  let [a, b] = r.pranzoCenaKcal;
  if (tipo === 'ON') {
    let piu = 0;
    if (slot === 'pranzo') piu = KCAL_A_ON - KCAL_A_OFF;
    else if (slot === 'cena') {
      const p = r.paneCenaON;
      piu = catalogo.alimenti.has(p.alimentoId) ? calcolaVoci(catalogo.alimenti, [{ alimentoId: p.alimentoId, grammi: p.grammi }])[0].nutrienti.kcal : 0;
    }
    a += piu; b += piu;
  }
  return { kcal: [Math.round(a), Math.round(b)], proteine: [...r.pranzoCenaProteine] };
}

const stato = (v, [a, b], tol) => (v < a * (1 - tol) ? 'sotto' : v > b * (1 + tol) ? 'sopra' : 'ok');

/** → { kcal: 'sotto'|'ok'|'sopra', proteine: …, complessivo: 'ok'|'attenzione', fascia }. */
export function valutaPiatto(catalogo, tipo, slot, totali) {
  const fascia = fasciaPiatto(catalogo, tipo, slot);
  const kcal = stato(arrotonda(totali.kcal, 0), fascia.kcal, TOLLERANZA_KCAL);
  const proteine = stato(arrotonda(totali.proteine, 1), fascia.proteine, TOLLERANZA_PROTEINE);
  return { kcal, proteine, complessivo: kcal === 'ok' && proteine === 'ok' ? 'ok' : 'attenzione', fascia };
}
