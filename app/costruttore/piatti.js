// Piatti miei del Costruttore libero (G2). Modulo puro: niente DOM, niente store.
// Un piatto è { id, nome, voci: [{alimentoId, grammi}] }; i valori nutrizionali non si salvano, si ricalcolano dal catalogo.
import { vociPasto } from '../nutrizione/pasti.js';
import { conVociPasto } from '../oggi/diario.js';
import { ruoloProposto } from '../ricette/editor.js';

export const CHIAVE_PIATTI = 'piatti-miei';
export const PIATTI_PREDEFINITO = [];
export const ORIGINE_LIBERO = 'costruttore-libero';
export const SLOT_DIARIO = ['colazione', 'shakeLeggero', 'pranzo', 'shakeClassico', 'cena', 'dolce', 'caffe'];
export const NOMI_SLOT = { colazione: 'Colazione', shakeLeggero: 'Shake leggero', pranzo: 'Pranzo', shakeClassico: 'Shake classico', cena: 'Cena', dolce: 'Dolce', caffe: 'Caffè' };

const pulisciVoci = (voci) => (Array.isArray(voci) ? voci : [])
  .filter((v) => v && typeof v.alimentoId === 'string' && Number.isFinite(Number(v.grammi)) && Number(v.grammi) > 0)
  .map((v) => ({ alimentoId: v.alimentoId, grammi: Number(v.grammi) }));

/** Lista grezza (anche vuota o sporca) → lista valida di piatti. */
export function normalizzaPiatti(grezzo) {
  if (!Array.isArray(grezzo)) return [];
  return grezzo
    .filter((p) => p && typeof p.id === 'string' && typeof p.nome === 'string' && p.nome.trim())
    .map((p) => ({ id: p.id, nome: p.nome.trim().replace(/\s+/g, ' ').slice(0, 60), voci: pulisciVoci(p.voci) }))
    .filter((p) => p.voci.length);
}

export function nuovoIdPiatto(piatti, adesso = Date.now()) {
  const usati = new Set((piatti ?? []).map((p) => p.id));
  let n = adesso;
  while (usati.has(`p-${n.toString(36)}`)) n++;
  return `p-${n.toString(36)}`;
}

/** Aggiunge un piatto (senza id) o sostituisce quello con lo stesso id. → { piatti, piatto } oppure { errore }. */
export function conPiatto(piatti, { id = null, nome, voci }, adesso = Date.now()) {
  const n = String(nome ?? '').trim().replace(/\s+/g, ' ');
  if (!n) return { errore: 'Scrivi un nome per il piatto.' };
  if (n.length > 60) return { errore: 'Il nome può avere al massimo 60 caratteri.' };
  const v = pulisciVoci(voci);
  if (!v.length) return { errore: 'Aggiungi almeno un alimento con i grammi.' };
  const lista = normalizzaPiatti(piatti);
  const piatto = { id: id && lista.some((p) => p.id === id) ? id : nuovoIdPiatto(lista, adesso), nome: n, voci: v };
  const esiste = lista.some((p) => p.id === piatto.id);
  return { piatti: esiste ? lista.map((p) => (p.id === piatto.id ? piatto : p)) : [...lista, piatto], piatto };
}

export function senzaPiatto(piatti, id) {
  return normalizzaPiatti(piatti).filter((p) => p.id !== id);
}

/** Voci utilizzabili (alimenti ancora presenti nel catalogo) + numero di alimenti non più disponibili. */
export function vociUsabili(catalogo, piatto) {
  const voci = piatto.voci.filter((v) => catalogo.alimenti.has(v.alimentoId));
  return { voci, mancanti: piatto.voci.length - voci.length };
}

/** Voci libere ({alimentoId, grammi}) di una ricetta dell'app, per partire da lì (le voci "q.b." senza grammi restano fuori). */
export function vociDaRicetta(catalogo, ricettaId, { tipo = 'OFF', pasto = 'pranzo' } = {}) {
  return vociPasto(catalogo, ricettaId, { tipo, pasto: pasto === 'cena' ? 'cena' : 'pranzo' })
    .filter((v) => !v.qb && v.grammi > 0 && !v.aggiuntaON)
    .map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi }));
}

/** Scrive le voci reali nel pasto del giorno (origine 'costruttore-libero'); il ruolo segue la categoria dell'alimento. */
export function conPiattoLiberoNelGiorno(catalogo, diario, data, slot, voci) {
  const complete = voci.filter((v) => Number(v.grammi) > 0 && catalogo.alimenti.has(v.alimentoId)).map((v) => ({
    alimentoId: v.alimentoId, grammi: Number(v.grammi), ruolo: ruoloProposto(catalogo, catalogo.alimenti.get(v.alimentoId)), qb: false, aggiuntaON: false,
  }));
  if (!complete.length) throw new Error('Aggiungi almeno un alimento con i grammi.');
  return conVociPasto(diario, data, slot, complete, ORIGINE_LIBERO);
}
