// Opzioni di vistaGiorno lette dallo store (impostazioni, mantenimento, piano della settimana, giorni ON abituali).
// Unico punto in cui Oggi e Piano della settimana costruiscono la vista, così mostrano gli stessi numeri.
import { kcalMantenimento } from '../salute/mantenimento.js';
import { normalizzaAbituali } from '../piano/settimana.js';

/** `quando` = giorno visualizzato (il mantenimento vale per i giorni in cui è attivo). */
export function opzioniVista(store, quando) {
  const imp = store.leggi('impostazioni', {});
  return {
    aggiustamentoKcal: Number(imp.aggiustamentoKcal) || 0,
    kcalObiettivoExtra: kcalMantenimento(store.leggi('mantenimento', null), quando),
    pianoSettimana: store.leggi('pianoSettimana', {}),
    giorniOnAbituali: normalizzaAbituali(store.leggi('giorniOnAbituali', null)),
    aggiustaPorzioni: true,
    cenaON: imp.cenaON === 'scalata' ? 'scalata' : 'piano',
  };
}
