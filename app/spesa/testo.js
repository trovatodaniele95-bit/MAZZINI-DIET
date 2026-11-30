// Testo da condividere (SPEC §5.5). Modulo puro.
import { formattaNumero, formattaQuantita } from '../nucleo/numeri.js';
import { repartiConProdotti, eProdotto } from './genera.js';

/** Dettaglio di una voce: "240 g (2 banane)", "q.b.", ecc. `ml` = l'alimento è una bevanda. */
export function descrizioneVoce(voce, ml = false) {
  if (voce.qb) return 'q.b.';
  let t = formattaQuantita(voce.grammi, { ml });
  if (voce.unita) t += ` (${formattaNumero(voce.unita.n)} ${voce.unita.nome})`;
  else if (voce.confezioni) t += ` (${formattaNumero(voce.confezioni.n)} × ${voce.confezioni.nome})`;
  return t;
}

/** Quantità di un prodotto del database nella lista: "250 g", "240 g (2 banane)". `alimento` può mancare. */
export function descrizioneProdotto(m, alimento = null) {
  const ml = !!alimento?.ml;
  let t = formattaQuantita(m.grammi, { ml });
  if (alimento?.unita?.grammi > 0) {
    const n = Math.round((m.grammi / alimento.unita.grammi) * 10) / 10;
    if (n > 0) t += ` (${formattaNumero(n, Number.isInteger(n) ? 0 : 1)} ${n === 1 ? alimento.unita.nome : alimento.unita.plurale})`;
  }
  return t;
}

/**
 * testoWhatsApp(lista, {titolo, vociManuali, alimenti, reparti, ordineReparti}) → string.
 * I prodotti del database tra le voci a mano entrano nel reparto del loro alimento se si passa `reparti` (catalogo.reparti)
 * e `alimenti`; altrimenti restano in "Da aggiungere" con la quantità. Le bevande (ml) si riconoscono da `lista.bevande` (impostato da generaSpesa) o, in alternativa,
 * da `alimenti` (Map id → alimento) passato nelle opzioni.
 */
export function testoWhatsApp(lista, { titolo = '', vociManuali = [], alimenti = null, reparti = null, ordineReparti = null } = {}) {
  const eMl = (v) => !!(lista.bevande?.has?.(v.alimentoId) || alimenti?.get?.(v.alimentoId)?.ml);
  const blocchi = [];
  const riga = (v) => `- ${v.nome} ${descrizioneVoce(v, eMl(v))}${v.grammiOspiti > 0 ? ` (di cui per ospiti ${formattaQuantita(v.grammiOspiti, { ml: eMl(v) })})` : ''}`;
  let manuali = vociManuali;
  let repartiTesto = lista.reparti.map((r) => ({ nome: r.nome, righe: r.voci.filter((v) => !v.inDispensa).map(riga) }));
  if (reparti && alimenti && vociManuali.some(eProdotto)) {
    const d = repartiConProdotti(lista, vociManuali, { alimenti, reparti }, ordineReparti);
    manuali = d.testi;
    repartiTesto = d.reparti.map((r) => ({
      nome: r.nome,
      righe: [...r.voci.filter((v) => !v.inDispensa).map(riga), ...r.prodotti.map((m) => `- ${m.testo} ${descrizioneProdotto(m, alimenti.get(m.alimentoId))}`)],
    }));
  }
  for (const r of repartiTesto) if (r.righe.length) blocchi.push([`*${r.nome}*`, ...r.righe].join('\n'));
  if (manuali.length) {
    blocchi.push(['*Da aggiungere*', ...manuali.map((m) => (eProdotto(m) ? `- ${m.testo} ${descrizioneProdotto(m, alimenti?.get?.(m.alimentoId))}` : `- ${m.testo}`))].join('\n'));
  }
  return `*Spesa Mazzini Diet* – ${titolo}\n\n` + blocchi.join('\n\n');
}

export function linkWhatsApp(testo) {
  return 'https://wa.me/?text=' + encodeURIComponent(testo);
}
