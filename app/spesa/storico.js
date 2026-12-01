// Storico delle spese (F14). Modulo puro. Chiave dello store: `storicoSpese` = array di spese chiuse, la più recente per prima.
// Si archiviano solo id e grammi (poco spazio); prezzi e totale scontrino sono facoltativi.

import { eProdotto } from './genera.js';

export const MAX_STORICO = 26;

/**
 * Voci da archiviare a partire dalla lista generata, dalle voci a mano e dagli id spuntati.
 * → [{ alimentoId, grammi|null, acquistato }] e [{ testo, acquistato }]. Le voci già in dispensa non si archiviano, salvo quelle spuntate (comprate con lo scontrino).
 */
export function vociDaArchiviare(lista, vociManuali = [], spuntati = []) {
  const fatti = new Set(spuntati);
  const dalla = (lista?.reparti ?? []).flatMap((r) => r.voci).filter((v) => !v.inDispensa || fatti.has(v.alimentoId))
    .map((v) => ({ alimentoId: v.alimentoId, grammi: v.qb ? null : (v.inDispensa ? v.grammiLordi : v.grammi), acquistato: fatti.has(v.alimentoId) }));
  // I prodotti del database si archiviano come le voci della lista (id e grammi); lo stesso alimento in due voci si unisce.
  for (const m of vociManuali.filter(eProdotto)) {
    const gia = dalla.find((x) => x.alimentoId === m.alimentoId);
    if (gia) { gia.grammi = gia.grammi === null ? m.grammi : Math.round((gia.grammi + m.grammi) * 10) / 10; gia.acquistato = gia.acquistato || fatti.has(m.id); }
    else dalla.push({ alimentoId: m.alimentoId, grammi: m.grammi, acquistato: fatti.has(m.id) });
  }
  const manuali = vociManuali.filter((m) => !eProdotto(m)).map((m) => ({ testo: m.testo, acquistato: fatti.has(m.id) }));
  return [...dalla, ...manuali];
}

/** Importo in euro da testo ("12,50", "12.5", "€ 12"): numero ≥ 0 con due decimali, altrimenti null. */
export function leggiImporto(testo) {
  if (testo === null || testo === undefined) return null;
  const n = parseFloat(String(testo).replace(/[€\s]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

/**
 * archiviaSpesa(storico, { data, voci, totale = null, selezione = null }) → nuovo storico (più recente per prima, al massimo 26).
 * Non muta l'input. Se esiste già una spesa con la stessa data e le stesse voci non viene duplicata.
 */
export function archiviaSpesa(storico, { data, voci, totale = null, selezione = null }) {
  const attuale = Array.isArray(storico) ? storico : [];
  const voce = {
    id: `${data}-${attuale.filter((s) => s.data === data).length + 1}`,
    data, voci: voci.map((v) => ({ ...v })),
    totale: Number.isFinite(totale) ? totale : null,
    selezione: selezione ? structuredClone(selezione) : null,
  };
  return [voce, ...attuale].slice(0, MAX_STORICO);
}

/** Totale speso per mese (solo le spese con totale): [{ mese: 'AAAA-MM', totale, spese }], dal più recente. */
export function totaliPerMese(storico) {
  const mesi = new Map();
  for (const s of storico ?? []) {
    const m = String(s.data).slice(0, 7);
    const e = mesi.get(m) ?? { mese: m, totale: 0, spese: 0, conTotale: 0 };
    e.spese += 1;
    if (Number.isFinite(s.totale)) { e.totale += s.totale; e.conTotale += 1; }
    mesi.set(m, e);
  }
  return [...mesi.values()].sort((a, b) => b.mese.localeCompare(a.mese))
    .map((e) => ({ mese: e.mese, totale: Math.round(e.totale * 100) / 100, spese: e.spese, conTotale: e.conTotale }));
}

/** Voci più acquistate (solo quelle spuntate): [{ chiave, alimentoId?, testo?, volte }], le più frequenti per prime. */
export function vociFrequenti(storico, quante = 5) {
  const conta = new Map();
  for (const s of storico ?? []) {
    for (const v of s.voci ?? []) {
      if (!v.acquistato) continue;
      const chiave = v.alimentoId ?? `testo:${String(v.testo).toLowerCase()}`;
      const e = conta.get(chiave) ?? { chiave, alimentoId: v.alimentoId, testo: v.testo, volte: 0 };
      e.volte += 1;
      conta.set(chiave, e);
    }
  }
  return [...conta.values()].sort((a, b) => b.volte - a.volte || a.chiave.localeCompare(b.chiave)).slice(0, quante);
}

/** "Ricompra come l'ultima volta": la selezione salvata con la spesa, pronta da rimettere in `spesa.selezione`. */
export function selezioneDaSpesa(voceStorico) {
  return voceStorico?.selezione ? structuredClone(voceStorico.selezione) : null;
}
