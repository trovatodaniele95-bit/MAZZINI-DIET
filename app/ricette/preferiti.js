// Preferiti e ultimi usati (F8). Modulo puro: niente DOM, niente store.
// Chiave dello store: `preferiti` = { alimenti: [{ alimentoId, grammiTipici }], ricette: [id] } (facoltativa).

export const PREFERITI_PREDEFINITO = { alimenti: [], ricette: [] };

/** Normalizza il valore letto dallo store (anche se mancante o di forma errata). */
export function normalizzaPreferiti(grezzo) {
  const g = grezzo && typeof grezzo === 'object' ? grezzo : {};
  const alimenti = (Array.isArray(g.alimenti) ? g.alimenti : [])
    .filter((x) => x && typeof x.alimentoId === 'string')
    .map((x) => ({ alimentoId: x.alimentoId, grammiTipici: Number.isFinite(x.grammiTipici) && x.grammiTipici > 0 ? x.grammiTipici : null }));
  const ricette = (Array.isArray(g.ricette) ? g.ricette : []).filter((x) => typeof x === 'string');
  return { alimenti, ricette: [...new Set(ricette)] };
}

export const èRicettaPreferita = (pref, id) => normalizzaPreferiti(pref).ricette.includes(id);
export const èAlimentoPreferito = (pref, id) => normalizzaPreferiti(pref).alimenti.some((x) => x.alimentoId === id);

/** Aggiunge o toglie una ricetta dai preferiti (restituisce un nuovo oggetto). */
export function alternaRicetta(pref, id) {
  const p = normalizzaPreferiti(pref);
  return { ...p, ricette: p.ricette.includes(id) ? p.ricette.filter((x) => x !== id) : [...p.ricette, id] };
}

/** Aggiunge o toglie un alimento dai preferiti; `grammiTipici` facoltativo. */
export function alternaAlimento(pref, alimentoId, grammiTipici = null) {
  const p = normalizzaPreferiti(pref);
  if (p.alimenti.some((x) => x.alimentoId === alimentoId)) return { ...p, alimenti: p.alimenti.filter((x) => x.alimentoId !== alimentoId) };
  return { ...p, alimenti: [...p.alimenti, { alimentoId, grammiTipici: grammiTipici > 0 ? grammiTipici : null }] };
}

const giorniDecrescenti = (diario) => Object.keys(diario ?? {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().reverse();

/** Ultime ricette usate (pranzo/cena dalle scelte del diario), dalla più recente, senza doppioni. Nessuna scrittura. */
export function ultimeRicette(diario, { max = 10, esiste = () => true } = {}) {
  const out = [];
  for (const data of giorniDecrescenti(diario)) {
    const s = diario[data]?.scelte ?? {};
    for (const id of [s.cena, s.pranzo]) {
      if (typeof id === 'string' && esiste(id) && !out.includes(id)) out.push(id);
    }
    if (out.length >= max) break;
  }
  return out.slice(0, max);
}

/**
 * Ultimi alimenti usati dal diario (voci di extra e di pasti modificati), dal più recente, con i grammi dell'ultima volta.
 * `filtro(alimentoId)` limita ai candidati utili. Nessuna scrittura.
 */
export function ultimiAlimenti(diario, { max = 10, filtro = () => true } = {}) {
  const visti = new Map();
  for (const data of giorniDecrescenti(diario)) {
    const rec = diario[data] ?? {};
    const voci = [
      ...[...(rec.extra ?? [])].reverse().flatMap((e) => e.voci ?? []),
      ...Object.values(rec.pasti ?? {}).flatMap((p) => p?.voci ?? []),
    ];
    for (const v of voci) {
      if (!v?.alimentoId || v.qb || visti.has(v.alimentoId) || !filtro(v.alimentoId)) continue;
      visti.set(v.alimentoId, v.grammi);
      if (visti.size >= max) return [...visti].map(([alimentoId, grammi]) => ({ alimentoId, grammi }));
    }
  }
  return [...visti].map(([alimentoId, grammi]) => ({ alimentoId, grammi }));
}

/** Scorciatoie da mostrare: preferiti prima, poi recenti non già presenti; al massimo `max`. */
export function scorciatoie(pref, recenti, { max = 6, filtro = () => true } = {}) {
  const p = normalizzaPreferiti(pref);
  const out = [];
  for (const x of p.alimenti) if (filtro(x.alimentoId)) out.push({ alimentoId: x.alimentoId, grammi: x.grammiTipici, preferito: true });
  for (const x of recenti) if (!out.some((o) => o.alimentoId === x.alimentoId)) out.push({ alimentoId: x.alimentoId, grammi: x.grammi, preferito: false });
  return out.slice(0, max);
}
