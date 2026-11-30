// Foglio "Cucina per N" (W19): grammi totali da pesare in pentola per le persone attive della Spesa.
import { cucinaPerPersone, personeAttive } from './cucina-per.js';
import { formattaNumero, formattaQuantita } from '../nucleo/numeri.js';

/** Quante persone cucinano (il pulsante serve solo da 2 in su). */
export const quantePersone = (ctx) => personeAttive(ctx.store).length;

/**
 * apriCucinaPer(ctx, { titolo, varianti: [{ chiave, etichetta, voci, daPiano? }] })
 * Se ci sono più varianti (es. OFF / Pranzo ON / Cena ON) mostra un selettore.
 */
export function apriCucinaPer(ctx, { titolo, varianti }) {
  const { h, apriFoglio, segmentato } = ctx.ui;
  const persone = personeAttive(ctx.store);
  const zona = h('div', { class: 'md-pila', 'aria-live': 'polite' });
  const nomeAl = (id) => ctx.catalogo.alimenti.get(id)?.nome ?? id;
  const ml = (id) => !!ctx.catalogo.alimenti.get(id)?.ml;
  const disegna = (chiave) => {
    const v = varianti.find((x) => x.chiave === chiave) ?? varianti[0];
    const r = cucinaPerPersone(v.voci, persone, v.daPiano);
    zona.replaceChildren(
      h('ul', { class: 'oggi-voci cucina-per' }, r.voci.map((x) => h('li', { class: 'oggi-voce cucina-per__voce' },
        h('span', { class: 'oggi-voce__nome' }, nomeAl(x.alimentoId)),
        h('span', { class: 'oggi-voce__q md-num' }, x.qb ? 'q.b.' : formattaQuantita(x.grammi, { ml: ml(x.alimentoId) }))))));
    return r;
  };
  const r0 = disegna(varianti[0].chiave);
  const nomi = persone.map((p) => p.nome).join(', ');
  const contenuto = h('div', { class: 'md-pila' },
    h('p', { class: 'md-secondario oggi-nota' }, `Grammi totali da pesare in pentola per ${persone.length} ${persone.length === 1 ? 'persona' : 'persone'} (${nomi}), porzione ×${formattaNumero(r0.moltiplicatore)}. Ognuno si serve la propria porzione del piano.`),
    varianti.length > 1 && segmentato({ etichetta: 'Giorno', valore: varianti[0].chiave, opzioni: varianti.map((x) => ({ valore: x.chiave, etichetta: x.etichetta, tono: 'neutro' })), onCambio: (c) => disegna(c) }),
    zona);
  return apriFoglio({ titolo, contenuto });
}
