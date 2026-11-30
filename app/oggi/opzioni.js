// Opzioni di vistaGiorno lette dallo store (impostazioni, mantenimento, piano della settimana, giorni ON abituali).
// Unico punto in cui Oggi, Settimana, Spesa, scarico della dispensa, Ricette, riassunto Claude e Progressi costruiscono
// la vista di un giorno: per la stessa data, gli stessi dati danno gli stessi grammi e totali.
import { kcalMantenimento } from '../salute/mantenimento.js';
import { normalizzaAbituali } from '../piano/settimana.js';

/**
 * Aggiustamento calorico (impostazioni.aggiustamentoKcal) valido in una certa data: vale dal giorno in cui è stato
 * applicato in avanti, i giorni passati non cambiano (W1). Ricostruito da `storicoAggiustamenti` ({data, deltaKcal}).
 * Dal giorno dell'ultima modifica registrata in avanti vale il valore attuale (anche per modifiche senza traccia, es. "Azzera").
 */
export function aggiustamentoAl(imp, quando) {
  const attuale = Number(imp?.aggiustamentoKcal) || 0;
  const storico = Array.isArray(imp?.storicoAggiustamenti) ? imp.storicoAggiustamenti : [];
  const voci = storico.filter((s) => typeof s?.data === 'string');
  if (!quando || !voci.length) return attuale;
  if (quando >= voci.reduce((m, s) => (s.data > m ? s.data : m), '')) return attuale;
  return voci.reduce((t, s) => (s.data <= quando ? t + (Number(s.deltaKcal) || 0) : t), 0);
}

/** `quando` = giorno visualizzato (aggiustamento e mantenimento valgono dalla loro data di inizio, non nei giorni passati). */
export function opzioniVista(store, quando) {
  const imp = store.leggi('impostazioni', {});
  const mant = kcalMantenimento(store.leggi('mantenimento', null), quando);
  return {
    aggiustamentoKcal: aggiustamentoAl(imp, quando),
    kcalObiettivoExtra: mant,
    kcalPorzioniExtra: mant,
    pianoSettimana: store.leggi('pianoSettimana', {}),
    giorniOnAbituali: normalizzaAbituali(store.leggi('giorniOnAbituali', null)),
    aggiustaPorzioni: true,
    cenaON: imp.cenaON === 'scalata' ? 'scalata' : 'piano',
  };
}
