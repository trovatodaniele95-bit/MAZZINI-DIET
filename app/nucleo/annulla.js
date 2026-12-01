// Azioni annullabili con toast "Annulla" (U7). Modulo senza DOM: il toast è iniettato (di solito `ui.toast`).
// Uso dalle schermate (disponibile come `ctx.annullabile`):
//   ctx.annullabile(['diario'], () => store.scrivi('diario', nuovo), 'Pranzo sostituito')
// Prima di eseguire l'azione si fotografano le chiavi dello store indicate; "Annulla" le ripristina.

/**
 * creaAnnullabile(store, toast) → annullabile(chiavi, azione, messaggio, { tipo = 'ok', durata = 6000, etichetta, azioni = [] }) → { annulla() }
 * - `azione` può essere sincrona o asincrona; se lancia, nulla viene annullato e l'errore risale.
 * - Il ripristino riscrive i valori precedenti (o rimuove la chiave se non esisteva).
 * - Se `azione` restituisce una Promise, anche il risultato di `annullabile` è una Promise.
 */
export function creaAnnullabile(store, toast) {
  return function annullabile(chiavi, azione, messaggio, { tipo = 'ok', durata = 6000, etichetta = 'Annulla', azioni = [] } = {}) {
    const esistenti = new Set(store.chiavi());
    const prima = chiavi.map((k) => [k, esistenti.has(k), store.leggi(k)]);
    const finisci = () => {
      let fatto = false;
      const annulla = () => {
        if (fatto) return;
        fatto = true;
        for (const [k, esisteva, valore] of prima) {
          if (esisteva) store.scrivi(k, valore); else store.rimuovi(k);
        }
      };
      toast(messaggio, { tipo, durata, azione: { etichetta, onClick: annulla }, azioni });
      return { annulla };
    };
    const esito = azione();
    if (esito && typeof esito.then === 'function') return esito.then(finisci);
    return finisci();
  };
}
