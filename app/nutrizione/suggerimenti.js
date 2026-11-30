// "Chiudi il divario" (F2): aggiunte suggerite quando la proiezione sta sotto il minimo. Modulo puro.
// Le aggiunte vengono dalle tabelle del piano (frutto E, pane integrale A, yogurt greco/whey per le proteine): nessun valore a mente,
// le kcal si calcolano con il motore. Il suggerimento non è un obbligo (il piano ammette ±50 kcal).
import { calcolaVoci, sommaNutrienti, arrotonda } from './calcolo.js';

export const SOGLIA_KCAL = 30; // sotto questa distanza dal minimo non si suggerisce nulla (rumore)
const ORA_LIMITE = 22;

function aggiunta(catalogo, id, nome, voci, motivo) {
  const calc = calcolaVoci(catalogo.alimenti, voci);
  const t = sommaNutrienti(calc.map((v) => v.nutrienti));
  return { id, nome, voci: voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi })), kcal: arrotonda(t.kcal, 0), proteine: arrotonda(t.proteine, 1), motivo };
}

/**
 * chiudiDivario(catalogo, vista, { ora }) → null | { mancanoKcal, mancanoProteine, aggiunte: [{id, nome, voci, kcal, proteine, motivo}] }.
 * `vista` = vistaGiorno; `ora` = ora locale 0–23 (dopo le 22 senza dolce non si suggerisce).
 */
export function chiudiDivario(catalogo, vista, { ora = 12 } = {}) {
  if (!vista || !catalogo?.piano) return null;
  if (ora >= ORA_LIMITE && !vista.scelte?.dolce) return null;
  const minKcal = vista.obiettivi.kcal[0];
  const minP = vista.obiettivi.proteine[0];
  const mancanoKcal = Math.max(0, Math.round(minKcal - vista.totali.proiezione.kcal));
  const mancanoProteine = Math.max(0, Math.round(minP - vista.totali.proiezione.proteine));
  if (mancanoKcal <= SOGLIA_KCAL && mancanoProteine <= 0) return null;
  const aggiunte = [];
  const ha = (id) => catalogo.alimenti.has(id);
  if (mancanoKcal > SOGLIA_KCAL) {
    // 1) frutto della tabella E più vicino al divario
    const frutti = (catalogo.piano.tabelle.E ?? []).filter((f) => ha(f.alimentoId))
      .map((f) => aggiunta(catalogo, `frutto-${f.alimentoId}`, `Frutto: ${catalogo.alimenti.get(f.alimentoId).nome}`, [{ alimentoId: f.alimentoId, grammi: f.grammi }], 'Frutto della tabella E'));
    if (frutti.length) aggiunte.push(frutti.reduce((m, x) => (Math.abs(x.kcal - mancanoKcal) < Math.abs(m.kcal - mancanoKcal) ? x : m)));
    // 2) pane integrale in grammi arrotondati a 5
    const pane = catalogo.piano.regole.paneCenaON?.alimentoId;
    if (pane && ha(pane)) {
      const kcalG = catalogo.alimenti.get(pane).per100.kcal / 100;
      const g = Math.min(150, Math.max(20, Math.round(mancanoKcal / kcalG / 5) * 5));
      aggiunte.push(aggiunta(catalogo, 'pane', `Pane integrale ${g} g`, [{ alimentoId: pane, grammi: g }], 'Carboidrato A della tabella'));
    }
  }
  if (mancanoProteine > 0) {
    if (ha('yogurt-greco-0')) aggiunte.push(aggiunta(catalogo, 'yogurt', 'Yogurt greco 0% 170 g', [{ alimentoId: 'yogurt-greco-0', grammi: 170 }], 'Mancano proteine'));
    if (mancanoProteine > 15 && ha('watt-whey-90-fiordilatte')) aggiunte.push(aggiunta(catalogo, 'whey', 'Whey 30 g', [{ alimentoId: 'watt-whey-90-fiordilatte', grammi: 30 }], 'Mancano proteine'));
  }
  return aggiunte.length ? { mancanoKcal, mancanoProteine, aggiunte } : null;
}
