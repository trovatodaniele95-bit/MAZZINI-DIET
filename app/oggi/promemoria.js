// Card "Da fare oggi" (F18). Modulo puro: calcola i promemoria all'apertura; nessuna notifica (su iOS la PWA non può programmarle).
// Chiave `promemoria` (facoltativa): { "<id>": "AAAA-MM-GG" } = rimandato fino a quel giorno (compreso).
import { aggiungiGiorni, giornoSettimana } from '../nucleo/date.js';
import { promemoriaMantenimento } from '../salute/mantenimento.js';

export const GIORNI_SENZA_PESO = 3;

const haNumero = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * promemoriaOggi({ oggi, misure, backup, spesa, ieri: {mangiati, previsti}, mantenimento, dataInizioPiano, rimandati })
 * → [{ id, testo, azione?: 'segna-ieri'|'vai-progressi'|'vai-impostazioni'|'vai-spesa'|'vai-progressi-peso' }]
 * `backup` = risultato di statoBackup(store, oggi) ({ serve, giorni, ultimo }).
 */
export function promemoriaOggi({ oggi, misure = null, backup = null, spesa = null, ieri = null, mantenimento = null, dataInizioPiano = null, rimandati = {} } = {}) {
  const giorni = misure?.giorni ?? {};
  const out = [];
  const visibile = (id) => !(rimandati?.[id] && oggi <= rimandati[id]);

  // Peso: solo per chi tiene già le misure (altrimenti sarebbe rumore al primo avvio).
  const conPeso = Object.keys(giorni).filter((d) => haNumero(giorni[d]?.peso)).sort();
  if (conPeso.length) {
    const ultimo = conPeso[conPeso.length - 1];
    if (ultimo < aggiungiGiorni(oggi, -(GIORNI_SENZA_PESO - 1))) out.push({ id: 'peso', testo: `Peso non inserito da ${GIORNI_SENZA_PESO} giorni o più: pesati stamattina a digiuno.`, azione: 'vai-progressi' });
  }
  if (giornoSettimana(oggi) === 'lun' && conPeso.length && !haNumero(giorni[oggi]?.vita)) {
    out.push({ id: 'vita', testo: 'È lunedì: misura la vita all\'ombelico.', azione: 'vai-progressi' });
  }
  if (backup?.serve) {
    out.push({ id: 'backup', testo: backup.ultimo ? `Ultimo backup ${backup.giorni} giorni fa: esportane uno nuovo.` : 'Non hai mai fatto un backup: i dati sono solo su questo telefono.', azione: 'vai-impostazioni' });
  }
  const g = giornoSettimana(oggi);
  if ((g === 'sab' || g === 'dom' || g === 'lun') && !(spesa?.selezione?.pasti?.length)) {
    out.push({ id: 'spesa', testo: 'Prepara la spesa della settimana.', azione: 'vai-spesa' });
  }
  if (ieri && ieri.mangiati > 0 && ieri.previsti > 0) {
    out.push({ id: 'ieri', testo: `Ieri ${ieri.previsti === 1 ? 'un pasto è rimasto' : `${ieri.previsti} pasti sono rimasti`} "previsto".`, azione: 'segna-ieri' });
  }
  const m = promemoriaMantenimento(mantenimento, { oggi, dataInizioPiano });
  if (m.dovuto) out.push({ id: 'mantenimento', testo: `Sono passate ${m.settimane} settimane: una settimana a mantenimento (+300 kcal)?`, azione: 'vai-progressi' });
  return out.filter((p) => visibile(p.id));
}

/** Nuovo oggetto `promemoria` con il promemoria rimandato fino a `fino`. */
export function rimandaPromemoriOggi(rimandati, id, fino) {
  return { ...(rimandati ?? {}), [id]: fino };
}
