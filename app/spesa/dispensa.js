// Scarico della dispensa in base a quanto è stato mangiato (F13b). Modulo puro: niente DOM, niente store.
import { aggiungiGiorni } from '../nucleo/date.js';
import { vistaGiorno } from '../oggi/diario.js';
import { arrotonda } from '../nutrizione/calcolo.js';
import { eProdotto } from './genera.js';
import { chiaveExtra } from './consumi.js';

/** Quanti giorni al massimo si scaricano in una volta (evita di svuotare la dispensa per un diario dimenticato). */
export const GIORNI_MASSIMI_SCARICO = 14;

/**
 * Intervallo da scaricare: dal giorno dopo l'ultimo scarico (o gli ultimi 7 giorni) fino a ieri incluso.
 * Oggi è escluso perché i pasti di oggi non sono ancora finiti. → { dal, al } oppure null se non c'è nulla da scaricare.
 */
export function intervalloScarico(oggi, ultimoScarico = null, massimo = GIORNI_MASSIMI_SCARICO) {
  const al = aggiungiGiorni(oggi, -1);
  let dal = ultimoScarico ? aggiungiGiorni(ultimoScarico, 1) : aggiungiGiorni(al, -6);
  const minimo = aggiungiGiorni(al, -(massimo - 1));
  if (dal < minimo) dal = minimo;
  return dal > al ? null : { dal, al };
}

/**
 * Grammi realmente mangiati dal diario tra `dal` e `al` (estremi inclusi): pasti con stato "mangiato" (con le voci
 * modificate dall'utente, se presenti) più gli extra. I pasti, i caffè e gli extra già scaricati in automatico (registro `scaricati` del diario, S2) non si contano di nuovo. `opzioni` (oggetto o funzione(data), da opzioniVista) rende la vista
 * di ogni giorno identica a quella di Oggi: tipo, scelte del piano e porzioni (W4). Le voci "q.b." non hanno grammi e sono ignorate.
 * → [{ alimentoId, grammi }] ordinato per alimentoId.
 */
export function consumiDaDiario(catalogo, diario, dal, al, opzioni = null) {
  const somma = new Map();
  for (let d = dal; d <= al; d = aggiungiGiorni(d, 1)) {
    if (!diario?.[d]) continue;
    let v;
    const op = typeof opzioni === 'function' ? opzioni(d) : (opzioni ?? {});
    try { v = vistaGiorno(catalogo, diario, d, op); } catch { continue; }
    const gia = diario[d].scaricati ?? {};
    const voci = [...v.pasti.filter((p) => p.stato === 'mangiato' && !gia[p.slot]).flatMap((p) => p.voci), ...v.extra.filter((e) => !gia[chiaveExtra(e.id)]).flatMap((e) => e.voci)];
    for (const x of voci) {
      if (x.qb || !Number.isFinite(x.grammi) || x.grammi <= 0) continue;
      somma.set(x.alimentoId, (somma.get(x.alimentoId) ?? 0) + x.grammi);
    }
  }
  return [...somma].map(([alimentoId, grammi]) => ({ alimentoId, grammi: arrotonda(grammi, 1) })).sort((a, b) => a.alimentoId.localeCompare(b.alimentoId));
}

/**
 * scaricaDispensa(dispensa, consumi) → { dispensa, scalati }.
 * Sottrae i consumi dagli alimenti presenti in dispensa (mai sotto zero). Gli alimenti non in dispensa sono ignorati.
 * `scalati` elenca solo le variazioni: [{ alimentoId, prima, dopo, grammi }]. Non muta l'input.
 */
export function scaricaDispensa(dispensa, consumi) {
  const mangiato = new Map();
  for (const c of consumi) mangiato.set(c.alimentoId, (mangiato.get(c.alimentoId) ?? 0) + c.grammi);
  const scalati = [];
  const nuova = dispensa.map((d) => {
    const m = mangiato.get(d.alimentoId) ?? 0;
    if (m <= 0 || d.grammi <= 0) return { ...d };
    const dopo = Math.max(0, arrotonda(d.grammi - m, 1));
    scalati.push({ alimentoId: d.alimentoId, prima: d.grammi, dopo, grammi: arrotonda(d.grammi - dopo, 1) });
    return { ...d, grammi: dopo };
  });
  return { dispensa: nuova, scalati };
}

/**
 * Voci spuntate che hanno un alimento, pronte per "Chiudi spesa" (Funzione A).
 * Dalla lista: le voci spuntate con grammi (quanto serve comprare, ospiti e dolci compresi; le "q.b." e quelle già in dispensa no).
 * Dalle voci a mano: i prodotti del database spuntati (alimento presente nel catalogo). Le voci di solo testo restano fuori.
 * Lo stesso alimento in più voci si somma. → [{ alimentoId, grammi, metti: true }] (`metti` è l'interruttore "Metti in dispensa").
 */
export function vociPerDispensa(lista, vociManuali = [], spuntati = [], catalogo = null) {
  const fatti = new Set(spuntati);
  const somma = new Map();
  const aggiungi = (alimentoId, grammi) => {
    if (!Number.isFinite(grammi) || grammi <= 0) return;
    somma.set(alimentoId, (somma.get(alimentoId) ?? 0) + grammi);
  };
  for (const v of (lista?.reparti ?? []).flatMap((r) => r.voci)) {
    if (!v.qb && !v.inDispensa && fatti.has(v.alimentoId)) aggiungi(v.alimentoId, v.grammi);
  }
  for (const m of vociManuali) {
    if (eProdotto(m) && fatti.has(m.id) && (!catalogo || catalogo.alimenti.has(m.alimentoId))) aggiungi(m.alimentoId, m.grammi);
  }
  return [...somma].map(([alimentoId, grammi]) => ({ alimentoId, grammi: arrotonda(grammi, 1), metti: true }));
}

/**
 * sommaInDispensa(dispensa, voci) → { dispensa, aggiunti }.
 * Mette in dispensa le voci con `metti !== false` e grammi > 0: se l'alimento c'è già, i grammi si sommano, altrimenti la riga
 * si aggiunge in fondo. `aggiunti` elenca le variazioni: [{ alimentoId, prima, dopo, grammi }]. Non muta l'input.
 */
export function sommaInDispensa(dispensa, voci) {
  const nuova = dispensa.map((d) => ({ ...d }));
  const aggiunti = [];
  for (const v of voci) {
    const g = Number(v?.grammi);
    if (v?.metti === false || !v?.alimentoId || !Number.isFinite(g) || g <= 0) continue;
    const riga = nuova.find((d) => d.alimentoId === v.alimentoId);
    if (riga) {
      const prima = riga.grammi;
      riga.grammi = arrotonda(prima + g, 1);
      aggiunti.push({ alimentoId: v.alimentoId, prima, dopo: riga.grammi, grammi: arrotonda(g, 1) });
    } else {
      nuova.push({ alimentoId: v.alimentoId, grammi: arrotonda(g, 1) });
      aggiunti.push({ alimentoId: v.alimentoId, prima: 0, dopo: arrotonda(g, 1), grammi: arrotonda(g, 1) });
    }
  }
  return { dispensa: nuova, aggiunti };
}
