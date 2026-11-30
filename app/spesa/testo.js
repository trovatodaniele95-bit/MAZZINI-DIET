// Testo da condividere (SPEC §5.5). Modulo puro.
import { formattaNumero, formattaQuantita } from '../nucleo/numeri.js';

/** Dettaglio di una voce: "240 g (2 banane)", "q.b.", ecc. `ml` = l'alimento è una bevanda. */
export function descrizioneVoce(voce, ml = false) {
  if (voce.qb) return 'q.b.';
  let t = formattaQuantita(voce.grammi, { ml });
  if (voce.unita) t += ` (${formattaNumero(voce.unita.n)} ${voce.unita.nome})`;
  else if (voce.confezioni) t += ` (${formattaNumero(voce.confezioni.n)} × ${voce.confezioni.nome})`;
  return t;
}

/**
 * testoWhatsApp(lista, {titolo, vociManuali}) → string.
 * Le bevande (ml) si riconoscono da `lista.bevande` (impostato da generaSpesa) o, in alternativa,
 * da `alimenti` (Map id → alimento) passato nelle opzioni.
 */
export function testoWhatsApp(lista, { titolo = '', vociManuali = [], alimenti = null } = {}) {
  const eMl = (v) => !!(lista.bevande?.has?.(v.alimentoId) || alimenti?.get?.(v.alimentoId)?.ml);
  const blocchi = [];
  for (const r of lista.reparti) {
    const voci = r.voci.filter((v) => !v.inDispensa);
    if (!voci.length) continue;
    blocchi.push([`*${r.nome}*`, ...voci.map((v) => `- ${v.nome} ${descrizioneVoce(v, eMl(v))}${v.grammiOspiti > 0 ? ` (di cui per ospiti ${formattaQuantita(v.grammiOspiti, { ml: eMl(v) })})` : ''}`)].join('\n'));
  }
  if (vociManuali.length) {
    blocchi.push(['*Da aggiungere*', ...vociManuali.map((m) => `- ${m.testo}`)].join('\n'));
  }
  return `*Spesa Mazzini Diet* – ${titolo}\n\n` + blocchi.join('\n\n');
}

export function linkWhatsApp(testo) {
  return 'https://wa.me/?text=' + encodeURIComponent(testo);
}
