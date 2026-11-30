// Pasti fuori casa e preset rapidi (F10). Modulo puro.
// I preset usano i valori del piano (docs/piano-sorgente.md): pizza margherita 1 pizza ≈ 900 kcal (alimento `pizza-margherita`,
// macro dal database), spritz ≈ 150 kcal (§8; stima senza macro). La "stima libera" accetta kcal e macro facoltativi.
export const SPRITZ_KCAL = 150;
export const PIZZA_ALIMENTO = 'pizza-margherita';
export const PIZZA_GRAMMI = 332;

/** Elenco dei preset da mostrare nel foglio "Fuori casa". `sostituisce` = pasto previsto che viene segnato come saltato. */
export const PRESET_FUORI_CASA = [
  { id: 'pizza', nome: 'Pizza in pizzeria', dettaglio: '1 pizza margherita (≈ 900 kcal)', sostituisce: 'cena' },
  { id: 'spritz', nome: 'Spritz', dettaglio: `≈ ${SPRITZ_KCAL} kcal: togli il dolce o il pane della cena`, sostituisce: null },
  { id: 'dolce-vero', nome: 'Dolce "vero"', dettaglio: 'Stima libera: inserisci le kcal', sostituisce: null, chiediKcal: true },
  { id: 'ristorante', nome: 'Cena al ristorante', dettaglio: 'Stima libera: inserisci le kcal', sostituisce: 'cena', chiediKcal: true },
  { id: 'libera', nome: 'Stima libera', dettaglio: 'Kcal e, se vuoi, proteine, carboidrati, grassi', sostituisce: null, chiediKcal: true },
];

const num = (x) => { const n = Number(String(x ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };

/**
 * Costruisce l'extra del giorno: { id, nome, preset, origine: 'fuori-casa', voci }.
 * `stima` = { kcal, proteine?, carboidrati?, grassi? } per i preset con stima; null per pizza e spritz.
 * Lancia Error se mancano le kcal di una stima.
 */
export function extraFuoriCasa(presetId, stima = null, { id = 'f' + Date.now().toString(36) } = {}) {
  const p = PRESET_FUORI_CASA.find((x) => x.id === presetId);
  if (!p) throw new Error('Preset sconosciuto: ' + presetId);
  const preset = presetId === 'ristorante' ? 'libera' : presetId;
  const base = { id, preset, origine: 'fuori-casa', nome: p.nome };
  if (presetId === 'pizza') return { ...base, voci: [{ alimentoId: PIZZA_ALIMENTO, grammi: PIZZA_GRAMMI }] };
  if (presetId === 'spritz') return { ...base, voci: [{ diretto: { kcal: SPRITZ_KCAL }, nome: 'Spritz', grammi: 0 }] };
  const kcal = num(stima?.kcal);
  if (!kcal) throw new Error('Inserisci le kcal della stima.');
  return {
    ...base,
    voci: [{ diretto: { kcal, proteine: num(stima.proteine), carboidrati: num(stima.carboidrati), grassi: num(stima.grassi), fibre: 0 }, nome: p.nome, grammi: 0 }],
  };
}
