// Spesa dal piano (S1). Modulo puro: niente DOM, niente store.
// Nella scheda Pasti della Spesa non si scelgono più i piatti: si scelgono i GIORNI e tutto il resto arriva dalla Settimana
// (pianoSettimana + diario, con la stessa precedenza di Oggi): pranzo, cena, dolce, tipo ON/OFF e ospiti di ogni pasto.
// `spesa.selezione` (schema 5) = { giorni: ['AAAA-MM-GG'], esclusi: ['AAAA-MM-GG|pranzo' | …|'cena' | …|'dolce'], includiFissi, persone }.
// Un pasto programmato "fuori casa" non entra mai nella lista; un pasto escluso a mano nemmeno (resta nel piano).
import { vistaGiorno } from '../oggi/diario.js';
import { vocePiano, ospitiProgrammati } from '../piano/settimana.js';
import { limitaOspiti } from '../nucleo/migrazioni.js';

export { convertiSelezioneVecchia } from './vecchia-selezione.js';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
import { chiaveEsclusione } from './vecchia-selezione.js';
export { chiaveEsclusione };

import { eSelezioneDalPiano } from './vecchia-selezione.js';
export { eSelezioneDalPiano };

/** Giorni validi e ordinati, senza doppioni. */
export const giorniOrdinati = (giorni) => [...new Set((Array.isArray(giorni) ? giorni : []).filter((d) => typeof d === 'string' && ISO.test(d)))].sort();

/**
 * Riepilogo dei giorni scelti, letto dal piano.
 * `dati` = { catalogo, diario, pianoSettimana, opzioniDi(dataISO) }.
 * → [{ data, tipo, pasti: [{ slot, nome, ricettaId, ospiti, fuori, escluso, incluso, voci? }],
 *      dolce: { dolceId, nome, persone, ospiti, escluso, incluso } | null }]
 * `incluso` = entra nella lista (né fuori casa né escluso). Gli ospiti sono quelli programmati nella Settimana.
 */
export function riepilogoDalPiano(dati, giorni, esclusi = []) {
  const ex = new Set(esclusi);
  return giorniOrdinati(giorni).map((data) => {
    const v = vistaGiorno(dati.catalogo, dati.diario, data, { ...dati.opzioniDi(data), pianoSettimana: dati.pianoSettimana });
    const vp = vocePiano(dati.pianoSettimana, data);
    const pasti = ['pranzo', 'cena'].map((slot) => {
      const p = v.pasti.find((x) => x.slot === slot);
      if (!p || !p.ricettaId) return null;
      const fuori = !!vp?.fuori.includes(slot);
      const escluso = ex.has(chiaveEsclusione(data, slot));
      const e = {
        slot, nome: p.nome, ricettaId: p.ricettaId, ospiti: fuori ? 0 : ospitiProgrammati(dati.pianoSettimana, data, slot),
        fuori, escluso, incluso: !fuori && !escluso, composto: !!p.composto,
      };
      // Piatto composto o con grammi modificati (da Oggi o dal Costruttore): la lista usa quei grammi.
      if (p.modificato) e.voci = p.voci.map((x) => ({ alimentoId: x.alimentoId, grammi: x.grammi, ruolo: x.ruolo ?? 'extra', qb: !!x.qb, aggiuntaON: !!x.aggiuntaON }));
      return e;
    }).filter(Boolean);
    const pd = v.pasti.find((x) => x.slot === 'dolce');
    let dolce = null;
    if (pd?.dolceId) {
      const ospiti = ospitiProgrammati(dati.pianoSettimana, data, 'dolce');
      const escluso = ex.has(chiaveEsclusione(data, 'dolce'));
      dolce = { dolceId: pd.dolceId, nome: pd.nome, persone: 1 + ospiti, ospiti, escluso, incluso: !escluso };
    }
    return { data, tipo: v.tipo, pasti, dolce };
  });
}

/**
 * Richiesta per `generaSpesa` dai giorni scelti: le chiavi dei giorni sono le date.
 * → { pasti, tipi, dolci, giorni } (solo ciò che è incluso).
 */
export function richiestaDalPiano(riepilogo) {
  const pasti = []; const tipi = {}; const dolci = [];
  for (const g of riepilogo) {
    tipi[g.data] = g.tipo;
    for (const p of g.pasti) {
      if (!p.incluso) continue;
      pasti.push({ giorno: g.data, pasto: p.slot, ricettaId: p.ricettaId, ...(p.ospiti > 0 ? { ospiti: p.ospiti } : {}), ...(p.voci ? { voci: p.voci } : {}) });
    }
    if (g.dolce?.incluso) dolci.push({ giorno: g.data, dolceId: g.dolce.dolceId, persone: g.dolce.persone });
  }
  return { pasti, tipi, dolci, giorni: riepilogo.map((g) => g.data) };
}

/** Totale degli ospiti dei pasti inclusi (il dolce non è un pasto). */
export const totaleOspitiRiepilogo = (riepilogo) => riepilogo.reduce((t, g) => t + g.pasti.reduce((s, p) => s + (p.incluso ? p.ospiti : 0), 0), 0);

/** Ospiti più alti su un singolo pasto incluso. */
export const ospitiMassimiRiepilogo = (riepilogo) => riepilogo.reduce((m, g) => g.pasti.reduce((x, p) => Math.max(x, p.incluso ? p.ospiti : 0), m), 0);

/**
 * Ospiti più alti su un singolo pasto per "Cucina per N", leggendo lo store: selezione dal piano (giorni da oggi in poi)
 * oppure, per una selezione vecchia, i `pasti` con `ospiti`.
 */
export function ospitiMassimiSelezione(store, oggi) {
  const sel = store.leggi('spesa', null)?.selezione;
  if (!eSelezioneDalPiano(sel)) return (sel?.pasti ?? []).reduce((m, p) => Math.max(m, limitaOspiti(p?.ospiti)), 0);
  const piano = store.leggi('pianoSettimana', {});
  const ex = new Set(sel.esclusi ?? []);
  let m = 0;
  for (const d of giorniOrdinati(sel.giorni)) {
    if (oggi && d < oggi) continue;
    for (const slot of ['pranzo', 'cena']) if (!ex.has(chiaveEsclusione(d, slot))) m = Math.max(m, ospitiProgrammati(piano, d, slot));
  }
  return m;
}
