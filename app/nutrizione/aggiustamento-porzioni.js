// Aggiustamento calorico applicato alle porzioni (F24). Modulo puro: niente DOM, niente store.
//
// `aggiustamentoKcal` (impostazioni) sposta l'intervallo obiettivo; qui lo si traduce in grammi reali, come dice il piano
// (§7: "+20 g di pasta o riso a pranzo"): le kcal extra vanno al carboidrato A del pasto (porzione A della tabella A) e,
// solo se il pasto non ha un A, alla porzione D (olio, frutta secca…). Le aggiunte fisse del piano (pane a cena ON) non si toccano.
import { calcolaVoci, sommaNutrienti, arrotonda } from './calcolo.js';

export const PASSO_GRAMMI_A = 5; // il carboidrato si pesa a passi di 5 g
export const FATTORE_MIN = 0.6;
export const FATTORE_MAX = 1.6;

/** Divide le kcal extra della giornata tra pranzo e cena (metà e metà; la cena prende l'eventuale resto). */
export function ripartisciKcalExtra(kcalGiorno) {
  const k = Number(kcalGiorno) || 0;
  const pranzo = Math.round(k / 2);
  return { pranzo, cena: k - pranzo };
}

function kcalVoce(catalogo, v) {
  return calcolaVoci(catalogo.alimenti, [v])[0].nutrienti.kcal;
}

/**
 * Applica `kcalExtra` (positive o negative) alle porzioni A (o, in mancanza, D) di UN pasto.
 * `pasto` = { voci: [{ alimentoId, grammi, ruolo, qb?, aggiuntaON? }], … } (anche con `nutrienti` già calcolati).
 * Restituisce un nuovo pasto con `voci` (grammi e nutrienti ricalcolati), `totali` e `adeguamento`:
 * { kcalRichieste, kcalApplicate, modifiche: [{ alimentoId, nome, da, a }] }. Se non c'è nulla da scalare, il pasto torna invariato.
 */
export function porzioniAggiustate(pasto, kcalExtra, catalogo, piano) {
  const extra = Number(kcalExtra);
  if (!pasto || !Array.isArray(pasto.voci) || !Number.isFinite(extra) || extra === 0) return pasto;
  const eleggibili = (ruolo) => pasto.voci
    .map((v, i) => ({ v, i }))
    .filter(({ v }) => v.ruolo === ruolo && !v.qb && !v.aggiuntaON && v.grammi > 0 && !v.diretto && catalogo.alimenti.has(v.alimentoId));
  let scelte = eleggibili('A');
  let ruolo = 'A';
  if (!scelte.length) { scelte = eleggibili('D'); ruolo = 'D'; }
  if (!scelte.length) return pasto;
  const kcalPrima = scelte.reduce((s, { v }) => s + kcalVoce(catalogo, v), 0);
  if (kcalPrima <= 0) return pasto;
  const fattore = Math.min(FATTORE_MAX, Math.max(FATTORE_MIN, 1 + extra / kcalPrima));
  const portioneD = new Map((piano?.tabelle?.D ?? []).map((d) => [d.alimentoId, d.grammi]));
  const modifiche = [];
  const voci = pasto.voci.map((v, i) => {
    const hit = scelte.find((s) => s.i === i);
    if (!hit) return v;
    let g = ruolo === 'A'
      ? Math.max(PASSO_GRAMMI_A, Math.round((v.grammi * fattore) / PASSO_GRAMMI_A) * PASSO_GRAMMI_A)
      : Math.max(1, Math.round(v.grammi * fattore));
    if (ruolo === 'D' && portioneD.has(v.alimentoId)) g = Math.min(g, Math.round(portioneD.get(v.alimentoId) * 1.5));
    if (g === v.grammi) return v;
    modifiche.push({ alimentoId: v.alimentoId, nome: catalogo.alimenti.get(v.alimentoId).nome, da: v.grammi, a: g });
    return { ...v, grammi: g };
  });
  if (!modifiche.length) return pasto;
  const conNutrienti = calcolaVoci(catalogo.alimenti, voci);
  const totali = sommaNutrienti(conNutrienti.map((v) => v.nutrienti));
  const totaliPrima = pasto.totali ?? sommaNutrienti(calcolaVoci(catalogo.alimenti, pasto.voci).map((v) => v.nutrienti));
  return {
    ...pasto, voci: conNutrienti, totali,
    adeguamento: { kcalRichieste: extra, kcalApplicate: arrotonda(totali.kcal - totaliPrima.kcal, 0), modifiche },
  };
}
