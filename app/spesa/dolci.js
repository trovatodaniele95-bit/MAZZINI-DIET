// Dolci nella Spesa, giorno per giorno (G3b). Modulo puro: nessun DOM, nessun accesso al dispositivo.
// `selezione.dolci` = [{ giorno, dolceId, persone }]: un dolce per giorno della settimana, con quante persone lo mangiano
// (1 = solo tu, fino a 13). Ogni persona mangia una porzione del dolce. Le vecchie selezioni con `includiDolce` e `dolceId`
// (un dolce per tutti i giorni scelti, solo per la persona principale) restano valide: si leggono con `dolciDellaSelezione`.
import { GIORNI, giornoSettimana } from '../nucleo/date.js';
import { MAX_OSPITI } from '../nucleo/migrazioni.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Chiave di giorno valida per un dolce: nome del giorno (selezioni vecchie) o data AAAA-MM-GG (Spesa dal piano). */
export const chiaveGiorno = (g) => GIORNI.includes(g) || (typeof g === 'string' && ISO.test(g));
const ordineChiavi = (a, b) => (GIORNI.includes(a) && GIORNI.includes(b) ? GIORNI.indexOf(a) - GIORNI.indexOf(b) : a < b ? -1 : a > b ? 1 : 0);

export const MAX_PERSONE_DOLCE = MAX_OSPITI + 1;

/** Persone che mangiano un dolce: intero da 1 a 13 (1 se manca o non è valido). */
export function limitaPersone(n) {
  const x = Math.trunc(Number(n));
  return Number.isFinite(x) && x >= 1 ? Math.min(MAX_PERSONE_DOLCE, x) : 1;
}

/** "1 persona", "3 persone". */
export const testoPersone = (n) => `${n} ${n === 1 ? 'persona' : 'persone'}`;

/**
 * Dolci di una selezione della spesa, normalizzati: al massimo uno per giorno, in ordine di settimana.
 * Se `dolci` non c'è (selezione vecchia), vale il dolce unico di prima: `includiDolce` + `dolceId` per ogni giorno con pasti scelti.
 */
export function dolciDellaSelezione(sel) {
  if (Array.isArray(sel?.dolci)) {
    const per = new Map();
    for (const d of sel.dolci) {
      if (chiaveGiorno(d?.giorno) && typeof d?.dolceId === 'string' && d.dolceId && !per.has(d.giorno)) {
        per.set(d.giorno, { giorno: d.giorno, dolceId: d.dolceId, persone: limitaPersone(d.persone) });
      }
    }
    return [...per.keys()].sort(ordineChiavi).map((g) => per.get(g));
  }
  if (sel?.includiDolce === true && typeof sel.dolceId === 'string' && sel.dolceId) {
    const pasti = Array.isArray(sel.pasti) ? sel.pasti : [];
    return GIORNI.filter((g) => pasti.some((p) => p?.giorno === g)).map((g) => ({ giorno: g, dolceId: sel.dolceId, persone: 1 }));
  }
  return [];
}

/** Nuovo elenco con il dolce del giorno impostato (`dolceId` null lo toglie); le persone restano se già c'erano. Non muta l'input. */
export function impostaDolce(dolci, giorno, dolceId) {
  const resto = dolci.filter((d) => d.giorno !== giorno);
  if (!dolceId) return resto;
  const prima = dolci.find((d) => d.giorno === giorno);
  return [...resto, { giorno, dolceId, persone: limitaPersone(prima?.persone) }];
}

/** Nuovo elenco con le persone del dolce di quel giorno (se c'è). Non muta l'input. */
export function impostaPersoneDolce(dolci, giorno, n) {
  return dolci.map((d) => (d.giorno === giorno ? { ...d, persone: limitaPersone(n) } : d));
}

/** Totale delle persone-porzione di dolce (per riepiloghi). */
export const totalePorzioniDolci = (dolci) => dolci.reduce((t, d) => t + limitaPersone(d.persone), 0);

/**
 * Dolci da compilare con una scelta rapida: uno per ciascun giorno (della settimana) coperto da `date` e presente in `giorni`,
 * quello del giorno secondo `dolceDelGiorno(dataISO)` (id, oppure null = "Nessun dolce": il giorno resta senza). 1 persona. Puro.
 */
export function dolciDaDate(date, giorni, dolceDelGiorno) {
  const per = new Map();
  for (const d of date) {
    const g = giornoSettimana(d);
    if (!giorni.includes(g) || per.has(g)) continue;
    const id = dolceDelGiorno(d);
    if (id) per.set(g, { giorno: g, dolceId: id, persone: 1 });
  }
  return GIORNI.filter((g) => per.has(g)).map((g) => per.get(g));
}
