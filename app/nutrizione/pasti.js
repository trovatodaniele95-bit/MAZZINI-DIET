// Scalatura ON e voci dei pasti (SPEC §5.2). Modulo puro.
import { arrotonda } from './calcolo.js';

export const SLOT_FISSI = ['colazione', 'shakeLeggero', 'shakeClassico', 'caffe'];

/** Rapporto ON/OFF della riga della tabella A dell'alimento (1 se non c'è). */
export function fattoreON(piano, alimentoId) {
  const riga = piano.tabelle.A.find((x) => x.alimentoId === alimentoId);
  return riga ? riga.on / riga.off : 1;
}

/**
 * Voci di un pasto del menù/ricettario, con scalatura ON a pranzo e pane a cena.
 * `cenaON` (F3): 'piano' (predefinito, +30 g di pane) oppure 'scalata' (il carboidrato A della cena ON segue la tabella A, niente pane).
 */
export function vociPasto(catalogo, ricettaId, { tipo, pasto, senzaPaneON = false, cenaON = 'piano' }) {
  const scalaCena = cenaON === 'scalata' && !senzaPaneON;
  const r = catalogo.ricette.get(ricettaId);
  if (!r) throw new Error('Ricetta sconosciuta: ' + ricettaId);
  const voci = r.ingredienti.map((i) => {
    let g = i.grammi;
    if (tipo === 'ON' && (pasto === 'pranzo' || (pasto === 'cena' && scalaCena)) && i.ruolo === 'A' && !i.qb) {
      g = i.grammiON != null ? i.grammiON : arrotonda(i.grammi * fattoreON(catalogo.piano, i.alimentoId), 0);
    }
    return { alimentoId: i.alimentoId, grammi: g, ruolo: i.ruolo, qb: !!i.qb, aggiuntaON: false };
  });
  if (tipo === 'ON' && pasto === 'cena' && !senzaPaneON && !scalaCena) {
    const p = catalogo.piano.regole.paneCenaON;
    voci.push({ alimentoId: p.alimentoId, grammi: p.grammi, ruolo: 'A', qb: false, aggiuntaON: true });
  }
  return voci;
}

/** Voci di un pasto fisso; nei giorni ON aggiunge quelle di `vociON`. */
export function vociFisso(catalogo, slot, tipo) {
  const f = catalogo.piano.pastiFissi[slot];
  if (!f) throw new Error('Pasto fisso sconosciuto: ' + slot);
  const base = f.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: 'fisso', qb: !!v.qb, aggiuntaON: false }));
  const on = tipo === 'ON'
    ? (f.vociON || []).map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: 'fisso', qb: !!v.qb, aggiuntaON: true }))
    : [];
  return base.concat(on);
}

/** Voci di un dolce del piano. */
export function vociDolce(catalogo, dolceId) {
  const d = catalogo.piano.dolci.find((x) => x.id === dolceId);
  if (!d) throw new Error('Dolce sconosciuto: ' + dolceId);
  return d.voci.map((v) => ({ alimentoId: v.alimentoId, grammi: v.grammi, ruolo: 'dolce', qb: !!v.qb, aggiuntaON: false }));
}
