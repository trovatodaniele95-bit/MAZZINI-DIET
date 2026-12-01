// Conversione delle vecchie selezioni della Spesa (pasti scelti per nome del giorno) nel formato "dal piano" (schema 5).
// Modulo puro, senza dipendenze dal resto della Spesa: lo usano la migrazione dello schema 5 e la Spesa stessa.
import { GIORNI, aggiungiGiorni, giornoSettimana } from '../nucleo/date.js';
import { vocePiano, SLOT_OSPITI, limitaOspitiPiano as limitaOspiti } from '../piano/settimana.js';

export const chiaveEsclusione = (data, slot) => `${data}|${slot}`;
/** Selezione nel formato dal piano (giorni) e non in quello vecchio (pasti per nome del giorno)? */
export const eSelezioneDalPiano = (sel) => Array.isArray(sel?.giorni);

/**
 * Converte una selezione vecchia (pasti con ricetta e ospiti per nome del giorno, tipi, dolci per giorno) nel formato dal piano
 * (schema 5). Ogni nome del giorno diventa la prima data tra `oggi` e `oggi`+6 con quel nome; le scelte esplicite della vecchia
 * selezione (ricette, tipo, dolce, ospiti, persone del dolce) vengono scritte nel piano di quelle date. I pasti e i dolci non
 * scelti diventano "esclusi". → { selezione, piano }. Non muta l'input; una selezione già nel formato nuovo torna uguale.
 */
export function convertiSelezioneVecchia(selezione, pianoSettimana, oggi) {
  const sel = selezione && typeof selezione === 'object' ? selezione : {};
  if (eSelezioneDalPiano(sel)) return { selezione: sel, piano: pianoSettimana ?? {} };
  const pasti = (Array.isArray(sel.pasti) ? sel.pasti : []).filter((p) => p && GIORNI.includes(p.giorno) && ['pranzo', 'cena'].includes(p.pasto));
  const dolciGrezzi = Array.isArray(sel.dolci) ? sel.dolci
    : (sel.includiDolce === true && sel.dolceId ? GIORNI.filter((g) => pasti.some((p) => p.giorno === g)).map((g) => ({ giorno: g, dolceId: sel.dolceId, persone: 1 })) : []);
  const dolci = dolciGrezzi.filter((d) => d && GIORNI.includes(d.giorno) && typeof d.dolceId === 'string' && d.dolceId);
  const nomi = GIORNI.filter((g) => pasti.some((p) => p.giorno === g) || dolci.some((d) => d.giorno === g));
  const dataDi = (g) => Array.from({ length: 7 }, (_, i) => aggiungiGiorni(oggi, i)).find((d) => giornoSettimana(d) === g);
  const piano = { ...(pianoSettimana ?? {}) };
  const giorni = []; const esclusi = [];
  for (const g of nomi) {
    const data = dataDi(g);
    giorni.push(data);
    const prima = vocePiano(piano, data) ?? { pranzo: null, cena: null, tipo: null, pizza: false, ospiti: {}, fuori: [] };
    const nuovo = { ...prima, tipo: sel.tipi?.[g] === 'ON' || sel.tipi?.[g] === 'OFF' ? sel.tipi[g] : (prima.tipo ?? 'OFF'), ospiti: { ...prima.ospiti } };
    for (const slot of ['pranzo', 'cena']) {
      const p = pasti.find((x) => x.giorno === g && x.pasto === slot);
      if (!p) { esclusi.push(chiaveEsclusione(data, slot)); continue; }
      if (typeof p.ricettaId === 'string') nuovo[slot] = p.ricettaId;
      nuovo.ospiti[slot] = limitaOspiti(p.ospiti);
    }
    const d = dolci.find((x) => x.giorno === g);
    if (d) { nuovo.dolce = d.dolceId; nuovo.ospiti.dolce = limitaOspiti((Number(d.persone) || 1) - 1); } else esclusi.push(chiaveEsclusione(data, 'dolce'));
    const ospitiScritti = Object.fromEntries(SLOT_OSPITI.filter((s) => nuovo.ospiti[s] > 0).map((s) => [s, nuovo.ospiti[s]]));
    piano[data] = {
      pranzo: nuovo.pranzo ?? null, cena: nuovo.cena ?? null, tipo: nuovo.tipo ?? 'OFF', pizza: !!nuovo.pizza,
      ...(nuovo.dolce !== undefined ? { dolce: nuovo.dolce } : {}),
      ...(Object.keys(ospitiScritti).length ? { ospiti: ospitiScritti } : {}),
      ...(nuovo.fuori?.length ? { fuori: nuovo.fuori } : {}),
    };
  }
  const { pasti: _p, tipi: _t, dolci: _d, includiDolce: _i, dolceId: _id, ...resto } = sel;
  void _p; void _t; void _d; void _i; void _id;
  return { selezione: { ...resto, giorni: giorni.sort(), esclusi, persone: resto.persone ?? ['daniele'], includiFissi: resto.includiFissi !== false }, piano };
}
