// Ricerca e "cosa ho in frigo" (SPEC §5.6). Modulo puro: niente DOM.
import { arrotonda, calcolaVoci, sommaNutrienti } from '../nutrizione/calcolo.js';
import { ultimeRicette } from './preferiti.js';

/** Minuscolo, senza accenti, spazi singoli. */
export function normalizza(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

/** kcal OFF arrotondate di una ricetta (gli ingredienti q.b. contano zero). */
export function kcalRicettaOFF(catalogo, ricetta) {
  const voci = calcolaVoci(catalogo.alimenti, ricetta.ingredienti.map((i) => ({ alimentoId: i.alimentoId, grammi: i.grammi, qb: !!i.qb })));
  return arrotonda(sommaNutrienti(voci.map((v) => v.nutrienti)).kcal, 0);
}

export function cercaRicette(ricette, { testo = '', categoria = null, pasto = null, tag = [], cucina = null, kcalMax = null } = {}, catalogo) {
  const parole = normalizza(testo).split(' ').filter(Boolean);
  const nomeAlimento = (id) => catalogo?.alimenti?.get(id)?.nome ?? id.replace(/-/g, ' ');
  const trovate = ricette.filter((r) => {
    if (categoria && r.categoria !== categoria) return false;
    if (pasto && !r.pasti.includes(pasto)) return false;
    if (cucina && r.cucina !== cucina) return false;
    if (tag.length && !tag.every((t) => (r.tag ?? []).includes(t))) return false;
    if (kcalMax !== null && kcalMax !== undefined) {
      if (!catalogo) throw new Error('kcalMax richiede il catalogo');
      if (kcalRicettaOFF(catalogo, r) > kcalMax) return false;
    }
    if (parole.length) {
      const pagliaio = normalizza([r.nome, ...r.ingredienti.map((i) => nomeAlimento(i.alimentoId)), ...(r.tag ?? [])].join(' '));
      if (!parole.every((p) => pagliaio.includes(p))) return false;
    }
    return true;
  });
  return trovate.sort((x, y) => x.nome.localeCompare(y.nome, 'it'));
}

export function cosaHoInFrigo(catalogo, disponibili, { maxMancanti = 0, ricette = [...catalogo.ricette.values()] } = {}) {
  const disp = new Set(disponibili);
  const out = [];
  for (const r of ricette) {
    const ids = [...new Set(r.ingredienti.map((i) => i.alimentoId))].filter((id) => !catalogo.alimenti.get(id)?.base);
    const mancanti = ids.filter((id) => !disp.has(id));
    if (mancanti.length <= maxMancanti) out.push({ ricettaId: r.id, nome: r.nome, mancanti });
  }
  return out
    .sort((x, y) => x.mancanti.length - y.mancanti.length || x.nome.localeCompare(y.nome, 'it'))
    .map(({ ricettaId, mancanti }) => ({ ricettaId, mancanti }));
}

/**
 * Elenco ricette con tutti i filtri combinati (testo, categoria, pasto, tag, cucina, preferite, recenti, frigo).
 * `filtri` = { testo, categoria, pasto, tag, cucina, preferite, recenti }; `frigo` = { disponibili: Set|array, maxMancanti } | null.
 * Con "Recenti" l'ordine è dal più recente; con il frigo, per ingredienti mancanti.
 * @returns {{r: object, mancanti: string[]|null}[]}
 */
export function elencoFiltrato(catalogo, filtri, { preferiti = [], diario = {}, frigo = null } = {}) {
  const tutte = [...catalogo.ricette.values()];
  const criteri = { testo: filtri.testo ?? '', categoria: filtri.categoria ?? null, pasto: filtri.pasto ?? null, tag: filtri.tag ? [filtri.tag] : [], cucina: filtri.cucina ?? null };
  let base = tutte;
  if (filtri.preferite) { const p = new Set(preferiti); base = base.filter((r) => p.has(r.id)); }
  const recenti = filtri.recenti ? ultimeRicette(diario, { max: 10, esiste: (id) => catalogo.ricette.has(id) }) : null;
  if (recenti) { const s = new Set(recenti); base = base.filter((r) => s.has(r.id)); }
  const trovate = cercaRicette(base, criteri, catalogo);
  if (frigo) {
    const ids = cosaHoInFrigo(catalogo, [...frigo.disponibili], { maxMancanti: frigo.maxMancanti });
    const mappa = new Map(ids.map((x) => [x.ricettaId, x.mancanti]));
    const ammesse = new Map(trovate.map((r) => [r.id, r]));
    return ids.filter((x) => ammesse.has(x.ricettaId)).map((x) => ({ r: ammesse.get(x.ricettaId), mancanti: mappa.get(x.ricettaId) }));
  }
  const out = trovate.map((r) => ({ r, mancanti: null }));
  if (recenti) out.sort((x, y) => recenti.indexOf(x.r.id) - recenti.indexOf(y.r.id));
  return out;
}
