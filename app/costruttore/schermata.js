// Segnaposto della Tappa 3: la tappa competente sostituisce questo file mantenendo il contratto (SPEC §3.3).
export const titolo = 'Costruttore';

export async function monta(contenitore, ctx) {
  contenitore.append(ctx.ui.vuoto({ icona: 'info', testo: 'In costruzione' }));
}
